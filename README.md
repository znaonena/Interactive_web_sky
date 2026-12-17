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
