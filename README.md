# 차오동 — Form in place

Three.js로 만든 차오동 3D 교차로 장면입니다. 검은 크롬 로고 조형물, 차량과 보행자, 신호등, 옥외 광고가 포함되어 있습니다.

## 로컬 실행

Node.js 22.18 이상이 필요합니다.

```sh
npm ci
npm run dev
```

[http://localhost:5177/](http://localhost:5177/)에서 장면을 열 수 있습니다. 같은 네트워크의 다른 기기에서는 터미널의 `Network` 주소를 사용하세요.

## Spotify 재생

주차된 흰색 트럭을 클릭하면 No Party For Cao Dong의 《瓦合》 앨범 화면이 열립니다. 플레이어에는 〈空〉이 먼저 표시되며, 아래로 스크롤하면 11개 수록곡을 각각 선택해 재생할 수 있습니다. Spotify 계정과 브라우저 환경에 따라 미리듣기가 제공될 수 있습니다. [Spotify 임베드 재생 안내](https://developer.spotify.com/documentation/embeds/tutorials/troubleshooting)

## GA4 이벤트

측정 ID는 `G-DK0WKNBPJP`입니다. `example_id`로 다음 8개 체험을 구분합니다.

| 체험 | `example_id` | 시작 시점 |
| --- | --- | --- |
| 3D 교차로 전체 | `intersection` | 3D 장면 준비 완료 |
| 트럭 · 맨홀 · 포스터 · 상점 정면 · 그래피티 | `truck` · `manhole` · `posters` · `storefront` · `graffiti` | 해당 대상을 눌러 확대 보기 진입 |
| Spotify 앨범 · 공식 SNS | `album_player` · `social_links` | 해당 창 열기 |

| 이벤트 | 기록 시점 | 주요 매개변수 |
| --- | --- | --- |
| `example_start` | 체험을 열거나 열린 체험이 다시 화면에 표시될 때 | `example_id`, `start_reason` (`open`, `resume`) |
| `example_end` | 확대 보기나 창을 닫거나, 탭을 숨기거나, 페이지를 떠날 때 | `example_id`, `end_reason` (`close`, `tab_hidden`, `page_exit`), `duration_ms` |
| `music_select` | 사이트의 곡 또는 앨범 버튼으로 재생을 요청할 때 | `music_item` (곡명 또는 앨범) |
| `music_play` · `music_pause` | Spotify API가 재생 시작·재개 또는 정지를 알릴 때 | `music_item` |
| `destination_click` | 공식 SNS 또는 상점 상품 링크를 누를 때 | `destination` (`instagram`, `x`, `youtube`, `gimbab_records`) |
| `interface_toggle` · `fullscreen_change` | 장면 정보 표시를 바꾸거나 전체 화면 상태가 실제로 바뀔 때 | `state` (`visible` / `hidden` 또는 `on` / `off`) |
| `scene_load_error` | 3D 장면 초기화에 실패해 오류 안내가 표시될 때 | `example_id` (`intersection`) |

모든 이벤트에 `example_id`가 포함됩니다. 체험 진입 횟수는 `example_start` 중 `start_reason=open`으로 집계합니다. `duration_ms`는 각 체험이 열린 상태에서 탭이 보였던 한 구간의 길이입니다. 상위 체험 시간에는 하위 체험 시간이 포함되므로 전체 체류 시간은 `intersection`만 사용합니다. 모바일 브라우저가 강제 종료되면 마지막 이벤트가 누락될 수 있습니다.

Spotify 기본 iframe으로 대체된 환경에서는 사이트 버튼의 재생 요청까지 측정합니다. GA4 보고서에서 체험별로 분석하려면 `example_id` 등의 문자 매개변수를 이벤트 범위 맞춤 측정기준으로, `duration_ms`를 밀리초 단위 맞춤 측정항목으로 등록합니다. [GA4 맞춤 정의 안내](https://support.google.com/analytics/answer/14240153?hl=ko)

## 검증

```sh
npm test
npm run build
npm run build:pages
```

## GitHub Pages

이 프로젝트의 Git 원격 저장소는 `znaonena/Interactive_web_sky`입니다. `main`에 푸시하면 [배포 워크플로](.github/workflows/deploy-pages.yml)가 빌드하고 `https://znaonena.github.io/Interactive_web_sky/`에 배포합니다. 저장소 **Settings → Pages → Build and deployment → Source**는 **GitHub Actions**로 설정합니다. 다른 이름의 저장소로 옮길 경우 `vite.config.ts`의 Pages `base` 경로도 바꿔야 합니다.

## 자료

- 원본 로고: `차오동 로고.jpg`. `npm run trace:logo`는 `src/assets/logo-vector.svg`와 `src/assets/logo-contours.json`을 다시 만듭니다.
- 포스터: `public/posters`.
- 보행자 모델과 출처: [모델 안내](public/models/pedestrians/README.md).
- 아스팔트 텍스처와 HDR 환경의 출처: [텍스처 안내](public/textures/README.md).
