-- 실행: Supabase 대시보드 SQL Editor 또는 psql로 이 파일 전체를 실행한다. (if not exists라 다시 실행해도 된다)
-- [pgvector] Postgres에서 벡터(숫자 배열)를 저장하고 거리로 검색하게 해 주는 확장
create extension if not exists vector;

-- 상품 테이블
create table if not exists products (
    id uuid primary key default gen_random_uuid(),
    ohouse_id text unique not null,
    name text not null,
    brand text,
    category text not null,
    price integer not null,
    image_url text not null,
    source_url text not null,
    status text not null default 'active' check (status in ('active', 'inactive', 'deleted')),
    created_at timestamptz default now(),
    updated_at timestamptz default now()
);

-- 상품 임베딩 테이블 (pgvector)
create table if not exists product_embeddings (
    id uuid primary key default gen_random_uuid(),
    product_id uuid references products(id) on delete cascade,
    embedding vector(512),  -- 512차원: 쓸 임베딩 모델이 정해지면 그 출력 차원에 맞춰 바꿔야 함
    created_at timestamptz default now()
);

-- 작업 로그 테이블
create table if not exists jobs (
    id uuid primary key default gen_random_uuid(),
    type text not null check (type in ('scrape', 'embed', 'inference', 'delete_embedding')),
    status text not null default 'pending' check (status in ('pending', 'processing', 'completed', 'failed')),
    payload jsonb,
    result jsonb,
    created_at timestamptz default now(),
    updated_at timestamptz default now()
);

-- 유사도 검색 함수 [pgvector] `<=>`는 코사인 거리. 1 - 거리 = 유사도(1에 가까울수록 비슷)
create or replace function match_products(
    query_embedding vector(512),
    match_count int default 10,
    match_threshold float default 0.7
)
returns table (
    id uuid,
    product_id uuid,
    similarity float
)
language plpgsql
as $$
begin
    return query
    select
        pe.id,
        pe.product_id,
        1 - (pe.embedding <=> query_embedding) as similarity
    from product_embeddings pe
    join products p on p.id = pe.product_id
    where p.status = 'active'
      and 1 - (pe.embedding <=> query_embedding) > match_threshold
    order by pe.embedding <=> query_embedding
    limit match_count;
end;
$$;

-- 인덱스: ivfflat은 벡터 검색을 빠르게 하는 근사 검색 인덱스 [pgvector]. 데이터가 적을 때는 효과가 없다
create index if not exists idx_products_status on products(status);
create index if not exists idx_products_category on products(category);
create index if not exists idx_product_embeddings_vector on product_embeddings
    using ivfflat (embedding vector_cosine_ops) with (lists = 100);
