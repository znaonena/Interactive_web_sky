# Google과 네이버에 차오동 사이트 등록하기

두 검색엔진에 제출할 사이트맵은 같습니다. 사이트맵은 검색할 페이지 주소를 모아 둔 파일입니다. 이 사이트의 3D 교차로와 확대 보기는 한 페이지에서 동작하므로 사이트맵에는 대표 주소 하나가 들어 있습니다.

| 용도 | 복사할 값 |
| --- | --- |
| 사이트 대표 주소 | `https://znaonena.github.io/Interactive_web_sky/` |
| 사이트맵 전체 주소 | `https://znaonena.github.io/Interactive_web_sky/sitemap.xml` |
| 네이버에 등록할 호스트 주소 | `https://znaonena.github.io` |

## Google

1. 이 사이트의 GA4 편집 권한이 있는 Google 계정으로 로그인합니다. [Google Search Console 열기](https://search.google.com/search-console/)
2. 왼쪽 위 사이트 선택 메뉴에서 **속성 추가**를 누릅니다. 처음이라면 바로 속성 선택 화면이 열립니다.
3. **URL 접두어**를 선택하고 위 표의 **사이트 대표 주소**를 마지막 슬래시까지 붙여넣은 뒤 **계속**을 누릅니다.
4. 소유권이 자동 확인되면 **속성으로 이동**을 누릅니다. 확인 방법을 묻는다면 **Google 애널리틱스 → 확인**을 누릅니다. 이 사이트에는 이미 GA4 태그가 있습니다. [Google 소유권 확인 안내](https://support.google.com/webmasters/answer/9008080?hl=ko)
5. 왼쪽 메뉴의 **Sitemaps(사이트맵)**를 엽니다. 입력칸에 사이트 주소가 미리 표시돼 있으면 `sitemap.xml`만 입력합니다. 빈칸이면 표의 **사이트맵 전체 주소**를 붙여넣습니다. **제출**을 누릅니다. [사이트맵 제출 안내](https://support.google.com/webmasters/answer/7451001?hl=ko)
6. 위쪽 **URL 검사** 입력칸에 **사이트 대표 주소**를 붙여넣고 Enter를 누릅니다. **색인 생성 요청**을 누릅니다. 나중에 같은 화면에서 색인 상태를 확인할 수 있습니다. [URL 검사 안내](https://support.google.com/webmasters/answer/9012289/?hl=ko)

**4단계에서 GA4 인증이 실패할 때**는 **HTML 파일** 방식을 선택해 Google이 제공하는 파일을 내려받습니다. 아래 GitHub 링크에서 파일을 원래 이름 그대로 올린 후 **Commit changes**를 누릅니다. 이 프로젝트는 그 파일을 사이트 첫 경로에 배포합니다. 저장소의 **Actions**에서 배포 성공을 확인하고 Google 화면에서 **확인**을 누릅니다. 인증 후에도 파일을 유지합니다. [프로젝트의 public 폴더에 업로드](https://github.com/znaonena/Interactive_web_sky/upload/main/public)

## 네이버

1. 네이버 계정으로 로그인하고 **웹마스터 도구**를 누릅니다. [네이버 서치어드바이저 열기](https://searchadvisor.naver.com/)
2. **사이트 관리 → 사이트 등록**에서 표의 **네이버에 등록할 호스트 주소**를 입력합니다. 네이버는 호스트 단위로 등록하므로 이 단계에서는 주소가 `.io`에서 끝납니다. [네이버 공식 교육 자료 15쪽](https://searchadvisor.naver.com/doc/wmt_guide_ps_websearch.pdf#page=15)
3. **HTML 파일 업로드**를 선택해 인증 파일을 내려받습니다. 이 화면을 열어 둡니다.
4. GitHub에서 계정 홈페이지를 배포하는 저장소 `znaonena.github.io`를 엽니다. 저장소가 없다면 **New repository**에서 이름을 정확히 `znaonena.github.io`로 입력하고 **Public**, **Add a README file**을 선택한 뒤 **Create repository**를 누릅니다. [GitHub 저장소 만들기](https://github.com/new) · [GitHub Pages 공식 안내](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)
5. 새로 만든 저장소의 첫 화면에서 **Add file → Upload files**를 누릅니다. 네이버에서 받은 파일을 원래 이름으로 올리고 **Commit changes**를 누릅니다. 이미 계정 홈페이지를 운영한다면 그 홈페이지의 기존 배포 방식으로 같은 파일을 최상위 경로에 게시합니다.
6. 새 저장소라면 **Settings → Pages → Build and deployment**를 엽니다. **Source**에서 **Deploy from a branch**, **Branch**에서 **main**, 폴더에서 **/(root)**를 선택하고 **Save**를 누릅니다.
7. 배포 후 네이버가 3단계 화면에 표시한 확인 파일 주소를 엽니다. `https://znaonena.github.io/네이버가준파일명.html`에서 파일이 열리면 네이버로 돌아가 **소유확인**을 누릅니다. 계정 홈페이지와 기존 3D 프로젝트는 별도 저장소에서 배포됩니다. [네이버 소유확인 안내](https://searchadvisor.naver.com/guide/faq-start-register)
8. 네이버에서 방금 등록한 사이트를 선택하고 **요청 → 사이트맵 제출**을 엽니다. 표의 **사이트맵 전체 주소**를 붙여넣고 **확인**을 누릅니다. 주소 앞부분이 미리 채워져 있으면 뒤에 `Interactive_web_sky/sitemap.xml`을 입력합니다. [네이버 사이트맵 안내](https://searchadvisor.naver.com/guide/request-feed)
9. **요청 → 웹 페이지 수집**에서 **사이트 대표 주소**를 제출합니다. 호스트 주소가 미리 채워져 있으면 뒤에 `Interactive_web_sky/`를 입력합니다. 이후 같은 화면에서 처리 결과를 확인할 수 있습니다. [네이버 수집 요청 안내](https://searchadvisor.naver.com/guide/request-crawl)

제출 후 두 검색엔진은 각각 사이트를 방문해 검색 결과 반영 여부를 결정합니다. Google은 **URL 검사**, 네이버는 **웹마스터 도구**에서 진행 상태를 확인할 수 있습니다.
