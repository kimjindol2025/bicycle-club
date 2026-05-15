# bicycle-club 완전버전 변경 문서

## 작업 일자: 2026-05-15

## 목적
bicycle-club을 모든 동호회 앱의 기준 베이스로 완성.
E2E 테스트 전체 통과 + 버그 제로 상태 달성.

---

## 발견한 버그 4개

### BUG-A: health 엔드포인트 없음
- **파일**: `app/server.fl`
- **문제**: `/api/health` 라우트 미등록
- **수정**: `(db/init)` 직후에 health 라우트 추가

### BUG-B: 가입신청 중복 체크 미흡
- **파일**: `app/join.fl`
- **문제**: name으로만 중복 체크 → 다른 name + 같은 phone으로 재신청 가능
- **수정**: phone이 있으면 `name OR phone` 조건으로 중복 체크

### BUG-C: 타클럽 회원등록 403 미흡
- **파일**: `app/members.fl` 46줄
- **문제**: `admin?` 만 체크 → zen-riders 어드민이 speed-club에도 회원 등록 가능
- **수정**: `club-admin?` 으로 교체 (클럽 소속 확인 포함)

### BUG-D: 타클럽 라이딩 목록 401 미흡
- **파일**: `app/rides.fl` 9줄
- **문제**: uid 존재만 체크 → 타클럽 회원도 조회 가능
- **수정**: `get-club-id` 비교 추가 + superadmin 예외 유지

---

## 신규 파일
- `e2e-test.js`: 9단계 E2E 검증 스크립트 (port 30320)

---

## 검증 시나리오
S1~S9: health, 클럽생성, 어드민, 가입신청, 라이딩, ZEN포인트, 피드/게시판, 클럽격리, 통계
