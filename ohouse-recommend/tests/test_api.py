from fastapi.testclient import TestClient
from app.main import app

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
