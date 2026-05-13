# bicycle-club 코드 정비 기획서

작성일: 2026-05-13  
목표: 버그 제거 → 설계 정리 → 기능 완성 → 보안 강화

---

## 수정 원칙

1. **버그 먼저** — 런타임 오류, 데이터 오류 우선
2. **작은 것부터** — 1줄 수정도 먼저 처리해서 ISSUES.md 소거
3. **검증 병행** — 각 Phase 완료 후 서버 재시작 + 테스트
4. **하나씩** — 여러 파일 동시 수정 금지, 혼재 방지

---

## Phase 1 — 버그 제거 (30분)
> 실제 오류 발생하거나 데이터가 틀리는 것 먼저

### 1-1. finance.fl 삭제
- **작업**: `app/finance.fl` 파일 삭제
- **이유**: server.fl에서 로드 안 됨, dues.fl이 완전 대체
- **위험도**: 없음 (데드코드)

### 1-2. archive.fl exif_data 제거
- **작업**: `archive.fl` INSERT SQL에서 `exif_data` 컬럼 제거
- **이유**: db.fl photos 테이블에 컬럼 없음 → 런타임 INSERT 오류
- **위험도**: 낮음

### 1-3. attendance.fl 위도 cos 값 수정
- **작업**: `$cos 0.73` → `$cos 0.793`
- **이유**: 서울 위도 37.5° 기준 cos 값. 현재 값은 8% 오차 → 체크인 범위 부정확
- **위험도**: 낮음

### 1-4. courses.fl snake_case 수정
- **작업**: `course_manager?` → `course-manager?` (2곳)
- **이유**: FreeLang v11 kebab-case 규칙 위반
- **위험도**: 없음

---

## Phase 2 — 인증 통일 (30분)
> render.fl의 6곳 중복 인증을 단일 헬퍼로 통일

### 2-1. render.fl 토큰→uid 헬퍼 추출
- **작업**: 
  ```lisp
  ;; render.fl 상단에 헬퍼 추가
  (defn token->uid [$token]
    (if (nil-or-empty? $token) nil
      (let [$r (db-query DB "SELECT id FROM members WHERE token=? AND status='active'" [$token])]
        (if (empty? $r) nil (get (first $r) "id")))))
  ```
- **이유**: 6곳에서 동일 SQL 반복 → 1곳에서 관리
- **변경 범위**: render.fl 6개 위치 교체

---

## Phase 3 — 기능 완성 (1시간)
> 있어야 하는데 빠진 로직 채우기

### 3-1. auth.fl ZEN 포인트 join_date 반영
- **작업**: `calc-zen-points`에 가입월수 × 5 계산 추가
- **수식**: `ride_count×10 + distance×0.5 + 가입월수×5`
- **이유**: 파라미터 받고 사용하지 않음

### 3-2. ZEN 레벨 기준 확정
- **현재**: ZEN-1 ~ ZEN-MAX (기준 불명확)
- **수정안**:
  | ZEN 포인트 | 레벨 |
  |-----------|------|
  | 0~99 | ZEN-1 |
  | 100~299 | ZEN-2 |
  | 300~699 | ZEN-3 |
  | 700+ | ZEN-MAX |

---

## Phase 4 — 구조 정리 (1시간)
> 단일 책임 원칙 위반 해결

### 4-1. sns.fl → contests.fl 분리
- **작업**: `sns.fl`에서 contests 관련 코드 분리 → `contests.fl` 신규 생성
- **server.fl**: `(load "./app/contests.fl")` 추가

### 4-2. clubs.fl stats 중복 제거
- **작업**: 두 엔드포인트 공통 로직 → `(defn get-club-stats [$club-id])` 헬퍼 추출

---

## Phase 5 — 성능 개선 (30분)
> 회원 수 증가 시 병목 예방

### 5-1. dues.fl SQL JOIN 적용
- **작업**: 2개 쿼리 + FreeLang filter → SQL LEFT JOIN 1개로 교체
- **효과**: 회원 100명 기준 O(n²) → O(n)

---

## Phase 6 — 보안 강화 (별도 논의)
> 외부 공개 전 필수

| 항목 | 작업 |
|------|------|
| HTTPS | Nginx reverse proxy + Let's Encrypt |
| 토큰 만료 | members 테이블 `token_expires_at` 컬럼 추가 |
| CSRF 보호 | 폼에 hidden CSRF 토큰 추가 |
| 토큰 URL 제거 | 세션 쿠키 방식으로 전환 (대규모 수정) |

---

## 작업 순서 요약

```
Phase 1  버그 제거     → 30분  (1-1, 1-2, 1-3, 1-4)
Phase 2  인증 통일     → 30분  (2-1)
Phase 3  기능 완성     → 1시간 (3-1, 3-2)
Phase 4  구조 정리     → 1시간 (4-1, 4-2)
Phase 5  성능 개선     → 30분  (5-1)
Phase 6  보안 강화     → 별도
─────────────────────────────
합계                   ~ 3.5시간
```

---

## 검증 방법

각 Phase 완료 후:
```bash
# 서버 재시작
node /root/kim/freelang-v11/bootstrap.js run app/server.fl

# 기본 동작 확인
GET  http://localhost:30320/
POST http://localhost:30320/action/login
GET  http://localhost:30320/?slug=hangang-riders&tab=home&token=xxx
```

Phase 3 완료 후:
```bash
# ZEN 포인트 검증
GET http://localhost:30320/api/hangang-riders/members/leaderboard
```

---

## 완료 기준

- [ ] Phase 1: `app/finance.fl` 없음, 서버 정상 시작
- [ ] Phase 2: render.fl에 `token->uid` 헬퍼 1개, 6곳 교체
- [ ] Phase 3: 라이딩 완료 후 ZEN 포인트 정상 증가
- [ ] Phase 4: `app/contests.fl` 신규 파일 존재
- [ ] Phase 5: dues 쿼리 SQL JOIN 1개로 단순화
