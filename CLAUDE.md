# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 저장소 위치

- **로컬**: `/root/kim/bicycle-club/`
- **Gogs**: `https://gogs.dclub.kr/kim/bicycle-club`
- **Git remote**: `https://kim:TOKEN@gogs.dclub.kr/kim/bicycle-club.git`
  - TOKEN = `4ecbeeb5794adc5fb4dc38beba56d8f05a90cfd2`
- **포트**: `30320`

## 실행 명령어

```bash
# 개발 실행
node /root/kim/freelang-v11/bootstrap.js run app/server.fl

# 헬스체크
curl http://localhost:30320/api/health

# 프로덕션
bash start.sh
```

## 언어 규칙 — FreeLang v11 전용

모든 `.fl` 파일은 FreeLang v11 문법. JavaScript/Node.js 직접 작성 금지.

```lisp
;; 함수 정의
(defn my-fn [$arg1 $arg2]
  (let [$x (+ $arg1 $arg2)]
    $x))

;; HTTP 라우트
(server-get "/api/path" (fn [$req] (server-json {:ok true})))
(server-post "/api/path" handle-fn)

;; DB 조회 (파라미터 바인딩 필수 — 문자열 연결 SQL 금지)
(db-query DB "SELECT * FROM table WHERE id=?" [$id])
(db-insert DB "table" {"id" "xxx" "name" "yyy"})
(db-exec DB "UPDATE table SET col=? WHERE id=?" [$val $id])

;; 요청 파싱
(get (get $req "params") "id")    ;; URL 파라미터
(get (get $req "query") "status") ;; 쿼리스트링
(json_parse (server_req_body $req)) ;; Body

;; 응답
(server-json {:ok true :data $result})
(server-html "<html>...</html>")
(server-status 404 {:error "not found"})
```

## 아키텍처

`app/server.fl`이 모든 모듈을 load하고 `server-start 30320` 호출.

```
server.fl → (load) → db.fl, auth.fl, members.fl, rides.fl,
                      courses.fl, archive.fl, finance.fl,
                      lounge.fl, render.fl
```

### 인증 패턴 (auth.fl)

```lisp
(defn get-uid [$req]   ;; token → member id, 없으면 nil
(defn get-role [$req]  ;; token → "admin" | "member" | nil
(defn res-401 []       ;; 인증 실패 응답
```

모든 보호된 엔드포인트에서 `(get-uid $req)` 호출 후 nil이면 `(res-401)` 반환.

### DB 패턴 (db.fl)

- DB 경로: `(define DB "/root/kim/bicycle-club/data/bicycle.sqlite")`
- `db/init` 함수에서 전체 테이블 CREATE TABLE IF NOT EXISTS
- `activity_logs`는 INSERT 전용 — UPDATE/DELETE 절대 금지 (이벤트 소싱)

### 소프트 삭제

모든 테이블에 `deleted_at TEXT` 컬럼. 삭제 시 `(now_iso)`로 설정.
조회 시 항상 `WHERE deleted_at IS NULL` 조건 포함.

## 핵심 비즈니스 로직

### 라이딩 참가 대기열
`ride_participants.status`: `confirmed` (정원 이내) / `waitlist` (초과)
참가 취소 시 waitlist 첫 번째를 자동으로 confirmed로 승격.

### 회원 티어 자동 계산
`total_distance_km` 기준:
- `< 200` → bronze
- `200~499` → silver
- `500~999` → gold
- `≥ 1000` → diamond

라이딩 완료(`POST /api/rides/:id/complete`) 시 참가자 `ride_count`/`total_distance_km` 갱신 후 티어 재계산.

### 정산 분담금
`finance_entries`의 해당 월 expense 합계 ÷ 활성 회원 수 = 인당 분담금.

## Git 규칙

```bash
git remote add origin https://kim:4ecbeeb5794adc5fb4dc38beba56d8f05a90cfd2@gogs.dclub.kr/kim/bicycle-club.git
git push origin master
```

Phase 단위 대형 작업은 `feature/<phase-name>` 브랜치, 소규모 수정은 `master` 직접.
