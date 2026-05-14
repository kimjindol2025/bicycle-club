# bicycle-club

자전거 동호회 멀티테넌트 플랫폼 — FreeLang v11 풀스택

하나의 서버로 여러 동호회를 운영한다. 각 동호회는 `/api/:slug/...` 경로로 완전히 격리된다.

## 실행

```bash
node /root/kim/freelang-v11/bootstrap.js run app/server.fl
```

포트 `30320`. DB는 MariaDB (`bicycle_club` 데이터베이스).

슈퍼어드민 토큰은 환경변수 `SUPER_ADMIN_TOKEN`으로 설정.

## API 구조

```
/api/clubs                   # 동호회 목록 (공개)
/api/clubs/:slug             # 동호회 상세 (공개)
/api/auth/login              # 로그인 → Bearer 토큰
/api/auth/me                 # 내 정보

/api/:slug/members           # 회원 CRUD
/api/:slug/rides             # 라이딩 이벤트 + 참가/대기열
/api/:slug/rides/:id/checkin # GPS 출석체크 (Haversine)
/api/:slug/dues              # 회비 납부 내역
/api/:slug/expenses          # 지출 내역
/api/:slug/finance/summary   # 월별 정산 요약
/api/:slug/courses           # 코스 라이브러리
/api/:slug/posts             # 게시판 + 댓글
/api/:slug/archive/logs      # 주행 로그 (Append-only)
/api/:slug/photos            # 사진 아카이브
/api/:slug/feed              # SNS 피드 + 좋아요
/api/:slug/contests          # 대회 기록
/api/:slug/join-requests     # 가입 신청 + 승인/거절
/api/:slug/stats             # 클럽 통계

/api/platform/stats          # 전체 현황 (슈퍼어드민)
```

## 인증

로그인: `POST /api/auth/login` — `{club_slug, name, phone}`

- `phone`은 필수. DB에 phone이 등록된 회원은 name+phone 일치 검증.
- 최초 로그인 시 phone을 DB에 등록 (이후 변경 불가).
- 응답 Bearer 토큰을 `Authorization: Bearer <token>` 헤더로 사용.

역할: `admin` / `treasurer` / `course_manager` / `member` / `associate`

슈퍼어드민 토큰은 모든 클럽에 접근 가능하며 members 토큰과 별도 테이블.

## 주요 설계

**멀티테넌트**: 모든 DB 쿼리에 `club_id` 조건 필수. 클럽 간 데이터 격리 보장.

**Append-only**: `activity_logs`, `dues_payments` 테이블은 INSERT 전용. UPDATE/DELETE 금지.

**소프트 삭제**: `deleted_at IS NULL` 조건으로 복구 가능.

**ZEN 포인트**: `ride_count×10 + total_distance_km×0.5 + 가입월수×5`
레벨: ZEN-1(0~99) → ZEN-2(100~299) → ZEN-3(300~699) → ZEN-MAX(700+)

**GPS 출석**: Haversine 공식, cos(위도)=0.793 근사. 집결지 반경 내 체크인만 인정.

## 파일 구조

```
app/
├── server.fl      # 진입점 — 모듈 load + server-start
├── db.fl          # 스키마 CREATE TABLE IF NOT EXISTS
├── auth.fl        # 인증 헬퍼 + 로그인 + ZEN 계산
├── clubs.fl       # 동호회 CRUD + 통계
├── members.fl     # 회원 CRUD
├── rides.fl       # 라이딩 + 대기열
├── attendance.fl  # GPS 체크인
├── dues.fl        # 회비 + 지출 + 정산
├── courses.fl     # 코스 라이브러리
├── lounge.fl      # 게시판 + 댓글
├── archive.fl     # 주행 로그 + 사진
├── join.fl        # 가입 신청 + 승인/거절
├── sns.fl         # 피드 + 좋아요
├── contests.fl    # 대회 기록
└── render.fl      # SSR HTML (JS 0줄)
```

## 개발 상태

- 백엔드 API: 전 기능 구현 완료
- 보안: 멀티테넌트 격리, token 노출 차단, phone 2단계 로그인
- QA: 43건 전체 통과
- SSR UI: render.fl — form POST + meta refresh, JS 없음
