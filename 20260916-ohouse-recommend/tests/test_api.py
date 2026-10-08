# [pytest] `uv run pytest`로 실행. 서버를 띄우지 않고 앱을 바로 호출해 응답을 확인한다.
from fastapi.testclient import TestClient  # [FastAPI/Starlette] 가짜 클라이언트로 API를 호출
from app.main import app

# DB를 쓰지 않는 뼈대 엔드포인트만 시험하므로 Supabase 키 없이도 통과한다.
client = TestClient(app)


def test_health_check():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_upload_image():
    response = client.post(
        "/api/user/upload",
        files={"file": ("test.jpg", b"fake-image-data", "image/jpeg")},
    )
    assert response.status_code == 200
    assert response.json()["filename"] == "test.jpg"


def test_get_recommendations():
    response = client.get("/api/user/recommend/test-job-id")
    assert response.status_code == 200
    data = response.json()
    assert data["job_id"] == "test-job-id"
    assert data["status"] == "pending"


def test_trigger_scrape():
    response = client.post(
        "/api/admin/scrape",
        json={"category": "조명", "max_pages": 3},
    )
    assert response.status_code == 200
    assert "스크래핑 시작" in response.json()["message"]


def test_update_product_status():
    response = client.post(
        "/api/admin/product/status",
        json={"product_id": "test-id", "status": "inactive"},
    )
    assert response.status_code == 200
    assert response.json()["new_status"] == "inactive"
