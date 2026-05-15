# bicycle-club 코드 문제점 및 수정 목록

마지막 업데이트: 2026-05-13

---

## 🔴 즉시 수정 필요

### 1. finance.fl — 완전 데드코드
- **위치**: `app/finance.fl` 전체
- **문제**: `server.fl`에서 로드하지 않음. `finance_entries` 테이블도 `db.fl`에 없음. `dues.fl`이 이미 대체 구현.
- **수정**: 파일 삭제 또는 `server.fl`에서 완전 제거
- **상태**: ✅ 완료 (finance.fl 파일 없음, 2026-05-15 검증 완료)

---

### 2. render.fl — 인증 로직 6곳 중복
- **위치**: `app/render.fl` 라인 347, 421, 445, 459, 461, 481
- **문제**: `auth.fl`의 `get-uid` 함수를 무시하고 토큰→uid 조회 SQL을 직접 인라인으로 6번 반복
- **중복 코드 예시**:
  ```lisp
  ;; 6곳 전부 이 패턴 반복
  $uid (let [$r (db-query DB "SELECT id FROM members WHERE token=? AND status='active'" [$token])]
         (if (empty? $r) nil (get (first $r) "id")))
  ```
- **수정**: `(get-uid $req)` 또는 토큰 직접 조회 헬퍼 함수로 통일
- **상태**: ✅ 완료 (render.fl 93-96줄에 `token->uid` 헬퍼 정의, 5곳에서 호출, 2026-05-15 검증 완료)

---

### 3. archive.fl — exif_data 컬럼 스키마 불일치
- **위치**: `app/archive.fl` 라인 77
- **문제**: `exif_data` 컬럼을 INSERT하지만 `db.fl`의 photos 테이블 정의에 해당 컬럼 없음 → 런타임 오류 발생
- **수정**: `db.fl` photos 테이블에 `exif_data TEXT` 추가, 또는 archive.fl에서 해당 필드 제거
- **상태**: ✅ 완료 (archive.fl INSERT에서 exif_data 필드 없음, 2026-05-15 검증 완료)

---

### 4. auth.fl — ZEN 포인트 join_date 미사용
- **위치**: `app/auth.fl` 라인 74~76
- **문제**: `calc-zen-points` 함수가 `$join-date` 파라미터를 받지만 함수 본문에서 전혀 사용하지 않음. 가입월수 × 5 점수 누락.
- **수정**:
  ```lisp
  ;; 현재 (잘못됨)
  (defn calc-zen-points [$ride-count $distance $join-date]
    (+ (* $ride-count 10) (* $distance 0.5)))  ;; join-date 미사용

  ;; 수정 후
  (defn calc-zen-points [$ride-count $distance $join-date]
    (let [$months (calc-months-since $join-date)]
      (+ (* $ride-count 10) (* $distance 0.5) (* $months 5))))
  ```
- **상태**: ✅ 완료 (auth.fl 73-76줄: join-date가 months-since 함수에 전달됨, 2026-05-15 검증 완료)

---

### 5. courses.fl — snake_case 함수 호출
- **위치**: `app/courses.fl` 라인 47, 80
- **문제**: `course_manager?` (snake_case) 호출 — FreeLang v11 규칙은 kebab-case
- **수정**: `course_manager?` → `course-manager?`
- **상태**: ✅ 완료 (courses.fl 47, 80줄 모두 `course-manager?` kebab-case 사용, 2026-05-15 검증 완료)

---

## 🟡 설계 문제

### 6. render.fl — 뷰와 데이터 레이어 혼합
- **위치**: `app/render.fl` 내 `render-home`, `render-more`, `render-archive` 함수
- **문제**: 렌더 함수 내부에서 `db-query` 직접 호출. 뷰 함수가 데이터 조회 책임까지 가짐.
- **권장**: 라우트 핸들러에서 데이터 조회 후 렌더 함수에 전달
- **상태**: ⚠️ 리팩터 권장

---

### 7. sns.fl — 대회(contests) 로직 혼재
- **위치**: `app/sns.fl` 전체
- **문제**: SNS 피드와 대회(contests) CRUD가 한 파일에 혼재. 단일 책임 원칙 위반.
- **권장**: `contests.fl` 분리 후 `server.fl`에 load 추가
- **상태**: ⚠️ 리팩터 권장

---

### 8. attendance.fl — 위도 cos 값 오류
- **위치**: `app/attendance.fl` 라인 3~7
- **문제**: `$cos 0.73` — 위도 43도 기준 값. 서울 위도 37.5도 기준은 `cos(37.5°) ≈ 0.793`이 맞음. 현재 값으로 경도 거리 약 8% 짧게 계산 → 반경 밖 사람도 자동 체크인 가능
- **수정**: `(define COS-LAT 0.793)` 으로 변경
- **상태**: ✅ 완료 (attendance.fl 6줄: $cos 0.793, 2026-05-15 검증 완료)

---

### 9. dues.fl — 애플리케이션 레벨 JOIN (성능)
- **위치**: `app/dues.fl` 라인 13~19
- **문제**: 회원 목록과 납부 목록을 각각 쿼리 후 FreeLang에서 `filter`로 결합 → 회원 증가 시 O(n²)
- **수정**: SQL `LEFT JOIN` 한 번으로 처리
- **상태**: ✅ 완료 (dues.fl 11-36줄: LEFT JOIN + COALESCE 구현됨, 2026-05-15 검증 완료)

---

### 10. clubs.fl — stats 쿼리 중복
- **위치**: `app/clubs.fl` 라인 92~130
- **문제**: `/api/:slug/stats`와 `/api/clubs/:slug/stats` 두 엔드포인트가 동일한 DB 쿼리 3개를 중복 실행
- **수정**: 내부 헬퍼 함수 `(defn get-club-stats [$club-id] ...)` 추출
- **상태**: ✅ 완료 (clubs.fl 102줄: get-club-stats 헬퍼 정의, 두 엔드포인트가 호출, 2026-05-15 검증 완료)

---

## ✅ 수정 완료

| 날짜 | 파일 | 수정 내용 |
|------|------|----------|
| 2026-05-13 | `join.fl` | `server-post` 닫힘 괄호 1개 추가 |
| 2026-05-13 | `join.fl` | `server-put` 닫힘 괄호 1개 추가 |
| 2026-05-13 | `render.fl` | `/action/join-ride` 닫힘 괄호 추가 |
| 2026-05-13 | `render.fl` | `render-nav` 인수 순서 수정 (`slug tab token` → `slug token tab`) |

---

## 보안 주의사항

| 항목 | 현황 | 해결 방법 |
|------|------|----------|
| HTTPS 없음 | ❌ HTTP 평문 | Nginx + Let's Encrypt |
| 토큰 URL 노출 | ❌ 히스토리에 기록 | 세션 쿠키로 전환 권장 |
| 토큰 만료 없음 | ❌ 영구 유효 | 만료 시간 컬럼 추가 |
| CSRF 보호 없음 | ❌ | CSRF 토큰 폼에 추가 |

**외부 공개 전 반드시 HTTPS 설정 필요.**
