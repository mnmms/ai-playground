-- pgvector 확장 활성화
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
    embedding vector(512),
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

-- 유사도 검색 함수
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

-- 인덱스
create index if not exists idx_products_status on products(status);
create index if not exists idx_products_category on products(category);
create index if not exists idx_product_embeddings_vector on product_embeddings
    using ivfflat (embedding vector_cosine_ops) with (lists = 100);
