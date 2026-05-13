# bicycle-club

자전거 동호회 운영 앱 — FreeLang v11 풀스택

## 저장소 위치

| 항목 | 경로 |
|------|------|
| **로컬** | `/root/kim/bicycle-club/` |
| **Gogs** | `https://gogs.dclub.kr/kim/bicycle-club` |
| **Git remote** | `https://kim:TOKEN@gogs.dclub.kr/kim/bicycle-club.git` |
| **포트** | `30320` |
| **DB** | `/root/kim/bicycle-club/data/bicycle.sqlite` |

## 실행

```bash
# 개발
node /root/kim/freelang-v11/bootstrap.js run app/server.fl

# 프로덕션
bash /root/kim/bicycle-club/start.sh
```

## 앱 구조 (5탭 IA)

| 탭 | 기능 |
|----|------|
| 대시보드 | 다음 라이딩 예보, 최근 활동, 공지 |
| 라이딩 | 모임 생성/참가, 코스 라이브러리, GPX |
| 아카이브 | 주행 로그, 사진 갤러리, 랭킹 |
| 라운지 | 게시판, 장비 리뷰, 중고 장터 |
| 시스템 | 회원 관리, 회비 정산, 데이터 내보내기 |

## 기술 스택

- **언어**: FreeLang v11 (`.fl`) — 백엔드 + 프론트엔드 모두
- **DB**: SQLite (`better-sqlite3` via FreeLang stdlib)
- **인증**: Bearer 토큰 (role: `admin` / `member`)
- **렌더링**: SSR HTML + JSON API (Hybrid)

## 파일 구조

```
bicycle-club/
├── app/
│   ├── server.fl     # 메인 진입점 (port 30320)
│   ├── db.fl         # 스키마 초기화
│   ├── auth.fl       # Bearer 인증, get-uid, get-role
│   ├── members.fl    # 회원 CRUD + 티어 (bronze→diamond)
│   ├── rides.fl      # 라이딩 이벤트 + 대기열 관리
│   ├── courses.fl    # 코스 라이브러리 + GPX 저장
│   ├── archive.fl    # 활동 로그(Append-only) + 사진
│   ├── finance.fl    # 회비 정산 자동화
│   ├── lounge.fl     # 게시판 + 댓글
│   └── render.fl     # 공통 HTML 레이아웃/CSS
├── public/
│   └── index.html    # 5탭 SPA Shell
├── data/
│   └── bicycle.sqlite
├── start.sh
├── CLAUDE.md         # Claude Code 가이드
└── README.md
```

## DB 핵심 테이블

| 테이블 | 용도 |
|--------|------|
| `members` | 회원 + 역할 + 티어 |
| `rides` | 라이딩 이벤트 (open/closed/completed) |
| `ride_participants` | 참가자 + 대기열 (confirmed/waitlist) |
| `courses` | 코스 정보 + GPX XML |
| `activity_logs` | 주행 로그 **Append-only** (이벤트 소싱) |
| `photos` | 사진 아카이브 |
| `finance_entries` | 회비 수입/지출 + 분담금 계산 |
| `posts` | 게시판 (notice/free/gear/market) |
| `comments` | 댓글 |

## 구현 로드맵

- **Phase 1** (Foundation): DB 스키마 + 인증 + 회원 CRUD
- **Phase 2** (MVP): 라이딩·코스·아카이브·정산·게시판
- **Phase 3** (On-the-Road): WebSocket 실시간 트래킹, 오프라인 Sync
- **Phase 4** (Optimization): 통계 배치, CI/CD
- **Phase 5** (Ecosystem): Strava/Garmin 연동, Open API

## 설계 원칙

1. **기록 불변성**: `activity_logs`는 INSERT 전용. 수정/삭제 금지
2. **대기열 자동화**: capacity 초과 시 waitlist 자동 전환
3. **티어 자동 갱신**: 누적 거리 기반 (200km→silver, 500km→gold, 1000km→diamond)
4. **정산 투명성**: 지출 입력 → 멤버 수 자동 분담 계산
