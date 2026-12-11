# 무료 타로 API 응답 형식 (tarotapi.dev, 키 불필요)

`GET https://tarotapi.dev/api/v1/cards/random?n=1` (CORS `access-control-allow-origin: *` 확인)

```json
{"nhits":1,"cards":[{"name":"Three of Swords","name_short":"sw03","value":"three","value_int":3,
 "suit":"swords","type":"minor","meaning_up":"...","meaning_rev":"...","desc":"..."}]}
```
- 카드 식별: `name_short` (메이저 `ar00`~`ar21`, 마이너 `wa|cu|sw|pe` + `ac|02..10`, 인물 `pa|kn|qu|ki`). 총 78개.
- 정/역방향 정보는 응답에 없음 → 앱이 로컬에서 50% 확률로 결정.
- 영어 의미는 사용하지 않고, `data/tarot-deck.json`의 한국어 의미를 `apiShort`로 매칭해 보여준다.

## 폴백
뽑기 버튼 1회당 API 최대 1회(5초 타임아웃, 재시도 없음). 네트워크 오류·HTTP 오류·알 수 없는 코드면
`data/tarot-deck.json`에서 로컬 무작위 추첨. 페이지 로드 시에는 API를 호출하지 않는다.
