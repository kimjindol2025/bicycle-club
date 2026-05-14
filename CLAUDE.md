# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 저장소 정보

- **로컬**: `/root/kim/bicycle-club/`
- **Gogs**: `https://gogs.dclub.kr/kim/bicycle-club`
- **Git remote**: `https://kim:4ecbeeb5794adc5fb4dc38beba56d8f05a90cfd2@gogs.dclub.kr/kim/bicycle-club.git`
- **포트**: `30320`
- **DB**: MariaDB — `bicycle_club` 데이터베이스

## 실행 명령어

```bash
# MariaDB 먼저 시작 (꺼져 있으면)
/data/data/com.termux/files/usr/bin/mariadbd --user=root > /tmp/mysql.log 2>&1 &

# 서버 시작
node /root/kim/freelang-v11/bootstrap.js run app/server.fl

# 포트 충돌 시 강제 종료 후 재시작
fuser -k 30320/tcp && sleep 2 && node /root/kim/freelang-v11/bootstrap.js run app/server.fl
```

---

## 코딩 규칙

### 1. 언어 — FreeLang v11 전용
- 모든 `.fl` 파일은 FreeLang v11 문법
- JavaScript/Node.js 직접 작성 금지
- HTML도 FreeLang `(server-html ...)` 또는 렌더 함수로 생성

### 2. 명명 규칙 — kebab-case 통일
```lisp
;; ✅ 올바름
(defn get-club-by-slug [$slug] ...)
(defn course-manager? [$uid] ...)
(now-iso)
(json-parse ...)
(server-req-body ...)
(nil-or-empty? $v)

;; ❌ 금지 (snake_case)
(defn get_club_by_slug [$slug] ...)
(now_iso)
(json_parse ...)
```

### 3. DB 연결 — MariaDB
```lisp
;; db.fl에 정의됨 — 다른 파일에서 그대로 사용
(define DB {"host" "localhost" "user" "root" "password" "" "database" "bicycle_club"})

;; 조회
(db-query DB "SELECT * FROM members WHERE club_id=? AND deleted_at IS NULL" [$club-id])

;; 실행 (INSERT/UPDATE/DELETE/CREATE)
(db-exec DB "INSERT INTO members (id,name) VALUES (?,?)" [$id $name])

;; SQL 인젝션 방지 — 문자열 연결 절대 금지
;; ❌ (db-query DB (str "SELECT * FROM members WHERE id='" $id "'") [])
;; ✅ (db-query DB "SELECT * FROM members WHERE id=?" [$id])
```

### 4. 소프트 삭제
```lisp
;; 삭제 시 — deleted_at 설정
(db-exec DB "UPDATE members SET deleted_at=? WHERE id=?" [(now-iso) $id])

;; 조회 시 — 반드시 조건 포함
(db-query DB "SELECT * FROM members WHERE club_id=? AND deleted_at IS NULL" [$club-id])
```

### 5. HTTP 라우트 패턴
```lisp
;; GET
(server-get "/api/:slug/members"
  (fn [$req]
    (let [$slug (get (get $req "params") "slug")
          $uid  (get-uid $req)]
      ...)))

;; POST
(server-post "/api/:slug/rides"
  (fn [$req]
    (let [$slug (get (get $req "params") "slug")
          $body (json-parse (server-req-body $req))]
      ...)))

;; 쿼리 파라미터
(get (get $req "query") "status")

;; 응답
(res-ok $data)          ;; {"ok":true,"data":...}
(res-err "메시지")       ;; {"ok":false,"error":...}
(res-401)               ;; 인증 실패
(res-403)               ;; 권한 없음
(res-404)               ;; 없음
```

### 6. 인증 패턴
```lisp
;; API 엔드포인트 — auth.fl의 헬퍼 사용
(let [$uid      (get-uid $req)          ;; token → member id
      $is-super (superadmin? $req)       ;; 슈퍼어드민 여부
      $is-admin (admin? $uid)]           ;; 동호회 admin 여부
  (if (nil-or-empty? $uid) (res-401) ...))

;; SSR 액션 핸들러 — render.fl의 헬퍼 사용
;; (token->uid $token) — form hidden 필드에서 온 토큰
(let [$token (get $body "token")
      $uid   (token->uid $token)]
  (if (nil-or-empty? $uid) (redirect-to "/") ...))
```

### 7. 멀티테넌트 — 모든 쿼리에 club_id 조건 필수
```lisp
;; ❌ 금지 — club_id 없음
(db-query DB "SELECT * FROM members" [])

;; ✅ 올바름
(db-query DB "SELECT * FROM members WHERE club_id=? AND deleted_at IS NULL" [$club-id])
```

### 8. SSR 렌더링 규칙 (render.fl)
```lisp
;; JS 0줄 — form POST + meta refresh redirect
(defn redirect-to [$url]
  (server-html (str "<html><head><meta http-equiv='refresh' content='0;url=" $url "'></head></html>")))

;; HTML escape 필수 — 사용자 입력 출력 시
(h $user-input)   ;; &, <, >, " 이스케이프

;; URL 빌더
(bc-url $slug $tab $token $extra)
;; → /?slug=xxx&tab=home&token=xxx
```

### 9. ID 생성 패턴
```lisp
;; 타임스탬프 기반 ID
(str "m-"  (now-ms))   ;; member
(str "r-"  (now-ms))   ;; ride
(str "p-"  (now-ms))   ;; post
(str "jr-" (now-ms))   ;; join_request
```

### 10. Append-only 테이블
`activity_logs`, `dues_payments` — INSERT 전용, UPDATE/DELETE 절대 금지.

---

## 아키텍처

```
server.fl
  ├── db.fl          — MariaDB 초기화, DB 연결 설정
  ├── auth.fl        — Bearer 토큰 인증, get-uid, admin?, superadmin?
  ├── clubs.fl       — 동호회 CRUD + stats
  ├── members.fl     — 회원 CRUD + ZEN 포인트
  ├── rides.fl       — 라이딩 + 참가자 + 대기열
  ├── dues.fl        — 회비 + 지출 + 정산
  ├── attendance.fl  — GPS 체크인 (Haversine, cos=0.793)
  ├── courses.fl     — 코스 라이브러리
  ├── lounge.fl      — 게시판 + 댓글
  ├── archive.fl     — 활동 로그 + 사진
  ├── join.fl        — 가입 신청 + 승인/거절
  ├── sns.fl         — SNS 피드 + 좋아요 + 대회
  └── render.fl      — SSR HTML 렌더링 + 폼 액션
```

**API 구조**: `/api/:slug/...` — 모든 경로에 동호회 slug 포함

---

## 슈퍼어드민

```
Bearer super-admin-token-bicycle-2026
```

모든 동호회에 접근 가능. `superadmin?` 함수로 확인.

---

## 비즈니스 로직

### ZEN 포인트 & 레벨
```
포인트 = ride_count×10 + total_distance_km×0.5 + 가입월수×5
ZEN-1: 0~99점
ZEN-2: 100~299점
ZEN-3: 300~699점
ZEN-MAX: 700점+
```

### 라이딩 참가 대기열
- `confirmed`: 정원 이내
- `waitlist`: 정원 초과
- 취소 시 waitlist 첫 번째 자동 승격

### 가입 신청 흐름
```
누구나 신청 → pending → admin 승인 → 회원 생성 + 토큰 발급
                      → admin 거절 → rejected
```

---

## 보안 규칙

### 11. 토큰·비밀값 노출 금지
```lisp
;; ❌ 금지 — 로그/응답에 토큰 포함
(println "token: " $token)
(res-ok {"token" $token "member_id" $id})   ;; 어드민 응답에 타인 토큰 노출

;; ✅ 올바름 — 본인 로그인 응답에만 토큰 포함
(res-ok {"token" $token "member" {...}})     ;; /api/auth/login 전용
```
- 서버 시작 로그에 실제 토큰값 출력 금지
- 환경변수: `(fl-env-get "SECRET_KEY" "dev-fallback")`

### 12. 개인정보 접근 제어 — 비어드민에게 민감 필드 숨김
```lisp
;; ❌ 금지 — 모든 인증 회원에게 phone/email/blood_type 반환
(db-query DB "SELECT id, name, phone, email, blood_type ... FROM members WHERE club_id=?" [$club-id])

;; ✅ 올바름 — 어드민 여부로 분기
(let [$is-admin (or (superadmin? $req) (admin? $uid))]
  (if $is-admin
    (db-query DB "SELECT id, name, phone, email, blood_type ... FROM members WHERE club_id=?" [$club-id])
    (db-query DB "SELECT id, name, bike_model, role, level ... FROM members WHERE club_id=?" [$club-id])))
```
민감 필드: `phone`, `email`, `blood_type`, `emergency_name`, `emergency_phone`, `token`

### 13. 입력값 허용 목록 검증
```lisp
;; ❌ 금지 — role 값 그대로 DB에 저장
(db-exec DB "UPDATE members SET role=? WHERE id=?" [$role $id])

;; ✅ 올바름 — 허용 목록 먼저 검증
(if (not (includes-item ["admin" "treasurer" "course_manager" "member" "associate"] $role))
  (res-err "허용되지 않는 role 값입니다")
  (db-exec DB "UPDATE members SET role=? WHERE id=?" [$role $id]))
```
enum성 컬럼(role, status, category 등)은 반드시 허용 목록 검증 후 저장.

### 14. SSR ↔ API 로직 동기화
같은 기능을 SSR(`render.fl`)과 API(`auth.fl` 등) 양쪽에서 처리할 때 검증 로직을 반드시 동일하게 유지.
```lisp
;; auth.fl (API) 와 render.fl (SSR) 의 로그인 검증이 동일해야 함
;; — name 체크, phone 체크, DB phone 일치 검증 모두 동일하게
```

### 15. superadmin 우회 — 슈퍼어드민 예외 처리 누락 방지
```lisp
;; ❌ 금지 — uid만 체크 (슈퍼어드민 401)
(if (nil-or-empty? $uid) (res-401) ...)

;; ✅ 올바름 — 슈퍼어드민 병렬 체크
(if (and (nil-or-empty? $uid) (not (superadmin? $req))) (res-401) ...)
```

---

## Git 워크플로우

```bash
git add -A
git commit -m "[Px] 작업 내용"
git push origin master
```

- Phase 단위 대형 작업: `feature/<phase-name>` 브랜치
- 소규모 수정: `master` 직접
- 커밋 전 서버 재시작 + API 검증 필수

---

## 작업 완료 체크리스트

1. [ ] 서버 재시작 오류 없음
2. [ ] API 검증 통과
3. [ ] Gogs 커밋 & 푸시
4. [ ] tasks.dclub.kr 태스크 완료 처리
5. [ ] 블로그 포스팅 (500자 이상)
6. [ ] ISSUES.md 해당 항목 상태 업데이트
