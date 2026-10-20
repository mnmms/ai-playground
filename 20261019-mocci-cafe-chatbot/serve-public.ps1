# 모찌 카페 챗봇을 임시로 인터넷에 공개합니다. (내 컴퓨터 + Cloudflare 빠른 터널)
#   .\serve-public.ps1            # 서버 8000번, 주소는 아래에 출력됨 (https://무작위.trycloudflare.com)
#   .\serve-public.ps1 -Port 8765 # 개발 서버와 포트가 겹치면 다른 번호로
# 멈추려면 Ctrl+C. 서버도 같이 꺼지고 주소는 바로 닫힙니다. 컴퓨터가 꺼지거나 이 창을 닫으면 접속이 끊깁니다.
param([int]$Port = 8000)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

# APP_ENV=production: /docs 숨김, .env.production 값(운영용 vLLM 주소 등)이 .env보다 우선
$env:APP_ENV = "production"

if (-not (Get-Command cloudflared -ErrorAction SilentlyContinue)) {
    throw "cloudflared가 없습니다. https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/ 에서 설치하세요."
}

# 서버는 내 컴퓨터 안(127.0.0.1)에서만 받습니다. 바깥에서는 터널을 통해서만 들어옵니다. (--reload 없음)
$server = Start-Process -FilePath "uv" -ArgumentList @("run", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", $Port) -PassThru -NoNewWindow
try {
    $ready = $false
    for ($i = 0; $i -lt 40 -and -not $ready; $i++) {
        try { $ready = (Invoke-WebRequest "http://127.0.0.1:$Port/healthz" -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200 } catch { Start-Sleep -Seconds 1 }
    }
    if (-not $ready) { throw "서버가 시작되지 않았습니다. 위 로그를 확인하세요." }
    Write-Host "서버 준비됨 (127.0.0.1:$Port). 터널을 엽니다. 아래에 나오는 https://...trycloudflare.com 주소가 공개 주소입니다."
    cmd /c "cloudflared tunnel --url http://127.0.0.1:$Port 2>&1"
}
finally {
    taskkill /PID $server.Id /T /F | Out-Null   # uv가 띄운 자식 프로세스까지 함께 종료
    Write-Host "서버를 종료했습니다."
}
