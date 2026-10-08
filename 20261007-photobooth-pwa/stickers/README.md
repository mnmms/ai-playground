# 스티커 팩

카메라 화면에 피사체처럼 놓고 옮기는 스티커 그림입니다. 앱은 `stickers/index.json`의 팩 목록을 읽고, 각 팩의 `index.json`에서 파일과 이름을 가져옵니다. 이 폴더가 없으면(예: 독립 배포의 `.vercelignore`로 뺀 배포본) 앱은 스티커 팩 줄을 숨깁니다.

| 팩 | 출처 | 사용 범위 |
|---|---|---|
| `muhan/` 무한도전 자막 14개 | 문구 저작권: MBC 무한도전. 스티커 시트 그림(누끼): **@squid_crusher** (원본 `source/sheet-squid_crusher.jpg`) | 개인 실습용. **허브 웹 사이트 배포본에는 일단 포함**(사용자 결정, 나중에 뺄 예정). 독립 배포에서는 `.vercelignore`로 제외 |

## 새 팩 추가

1. 흰 바탕 위에 스티커가 여러 개 있는 시트 이미지를 `source/`에 넣습니다.
2. 이 앱 폴더에서 잘라 냅니다 (자세한 옵션은 `tools/extract_stickers.py` 맨 위 설명).

   ```bash
   python tools/extract_stickers.py stickers/source/<시트>.jpg stickers/<팩 이름>
   ```

3. 번호별 결과를 보고, 잘못 붙거나 갈라진 것만 `--merge`, `--hsplit`, `--drop`으로 고쳐 다시 돌립니다.
4. `<팩 이름>/index.json`에 이름·출처·파일별 이름을 적고, `stickers/index.json`의 `packs`에 팩 이름을 추가합니다.
5. 출처와 사용 범위를 위 표에 적습니다.
