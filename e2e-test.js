// bicycle-club E2E 테스트
// 실행: node e2e-test.js
const http = require('http');

const SUPER = 'super-admin-token-bicycle-2026';
let passed = 0, failed = 0;
const failures = [];

async function req(method, path, body = null, token = null) {
  return new Promise((resolve) => {
    const data = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = 'Bearer ' + token;
    if (data) headers['Content-Length'] = Buffer.byteLength(data);
    const r = http.request({ hostname: 'localhost', port: 30320, path, method, headers }, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(d) }); }
        catch { resolve({ status: res.statusCode, body: d }); }
      });
    });
    r.on('error', e => resolve({ status: 0, body: e.message }));
    if (data) r.write(data);
    r.end();
  });
}

function ok(name, cond, actual) {
  if (cond) { process.stdout.write(`  ✓ ${name}\n`); passed++; }
  else { process.stdout.write(`  ✗ ${name}  ← ${JSON.stringify(actual)}\n`); failed++; failures.push(name); }
}

async function run() {
  console.log('\n=== bicycle-club E2E 검증 ===\n');

  // S1: 헬스 체크
  console.log('[S1] 헬스 체크');
  const h = await req('GET', '/api/health');
  ok('health 200', h.status === 200, h.status);
  ok('service=bicycle-club', h.body?.data?.service === 'bicycle-club', h.body?.data?.service);
  ok('port=30320', h.body?.data?.port === 30320, h.body?.data?.port);

  // S2: 클럽 생성
  console.log('\n[S2] 클럽 생성');
  const cA = await req('POST', '/api/clubs', { slug: 'zen-riders', name: '젠 라이더스', location: '서울' }, SUPER);
  ok('clubA 생성 200', cA.status === 200, cA.status);
  ok('clubA ok', cA.body?.ok === true, cA.body);
  const cAid = cA.body?.data?.id;
  ok('clubA id 존재', !!cAid, cAid);

  const cB = await req('POST', '/api/clubs', { slug: 'speed-club', name: '스피드 클럽', location: '부산' }, SUPER);
  ok('clubB 생성 200', cB.status === 200, cB.status);

  const dup = await req('POST', '/api/clubs', { slug: 'zen-riders', name: '중복' }, SUPER);
  ok('중복 slug 거부', dup.body?.ok === false, dup.status);

  const unauth = await req('POST', '/api/clubs', { slug: 'hack', name: '해킹' });
  ok('미인증 거부 403', unauth.status === 403, unauth.status);

  const clubs = await req('GET', '/api/clubs');
  ok('클럽 목록 2개+', (clubs.body?.data?.length ?? 0) >= 2, clubs.body?.data?.length);

  // S3: 어드민 등록 + 로그인
  console.log('\n[S3] 어드민 등록 + 로그인');
  const adminReg = await req('POST', '/api/zen-riders/members',
    { name: '김관장', phone: '010-1111-0001', role: 'admin', bike_model: 'Trek' }, SUPER);
  ok('어드민 등록 200', adminReg.status === 200, adminReg.status);

  const adminLogin = await req('POST', '/api/auth/login',
    { club_slug: 'zen-riders', name: '김관장', phone: '010-1111-0001' });
  ok('어드민 로그인 200', adminLogin.status === 200, adminLogin.status);
  const adminTok = adminLogin.body?.data?.token;
  ok('어드민 토큰 발급', !!adminTok, adminTok);

  // S4: 가입신청 → 승인 → 로그인 → me
  console.log('\n[S4] 가입신청 → 승인 → 로그인');
  const jr = await req('POST', '/api/zen-riders/join-requests',
    { name: '홍길동', phone: '010-2222-0001', email: 'hong@test.com', bike_model: 'Giant' });
  ok('가입신청 200', jr.status === 200, jr.status);
  const jid = jr.body?.data?.id;
  ok('신청 id 존재', !!jid, jid);

  const dup2 = await req('POST', '/api/zen-riders/join-requests', { name: '중복', phone: '010-2222-0001' });
  ok('중복 신청 거부', dup2.body?.ok === false, dup2.body);

  const jlist = await req('GET', '/api/zen-riders/join-requests', null, adminTok);
  ok('신청 목록 1건+', (jlist.body?.data?.length ?? 0) >= 1, jlist.body?.data?.length);

  const appr = await req('PUT', `/api/zen-riders/join-requests/${jid}/approve`, {}, adminTok);
  ok('승인 200', appr.status === 200, appr.status);
  ok('approved=true', appr.body?.data?.approved === true, appr.body?.data);
  const memId = appr.body?.data?.member_id;
  ok('member_id 존재', !!memId, memId);

  const mLogin = await req('POST', '/api/auth/login',
    { club_slug: 'zen-riders', name: '홍길동', phone: '010-2222-0001' });
  ok('회원 로그인 200', mLogin.status === 200, mLogin.status);
  const mTok = mLogin.body?.data?.token;
  ok('회원 토큰 발급', !!mTok, mTok);

  const me = await req('GET', '/api/auth/me', null, mTok);
  ok('me 200', me.status === 200, me.status);
  ok('이름=홍길동', me.body?.data?.name === '홍길동', me.body?.data?.name);
  ok('level 존재', !!me.body?.data?.level, me.body?.data?.level);

  // S5: 라이딩 세션 → 참가 → GPS 체크인 → 출석부
  console.log('\n[S5] 라이딩 세션 → 참가 → GPS 체크인');
  const ride = await req('POST', '/api/zen-riders/rides', {
    title: '주말 한강 라이딩', course_name: '한강 코스',
    scheduled_at: '2026-05-20T07:00:00', meet_location: '여의도',
    meet_lat: 37.526, meet_lng: 126.924, capacity: 20,
    distance_km: 40, difficulty: 'intermediate'
  }, adminTok);
  ok('라이딩 생성 200', ride.status === 200, ride.status);
  const rid = ride.body?.data?.id;
  ok('라이딩 id 존재', !!rid, rid);

  const rlist = await req('GET', '/api/zen-riders/rides', null, mTok);
  ok('라이딩 목록 1건+', (rlist.body?.data?.length ?? 0) >= 1, rlist.body?.data?.length);

  const join = await req('POST', `/api/zen-riders/rides/${rid}/join`, {}, mTok);
  ok('참가 200', join.status === 200, join.status);
  ok('status=confirmed', join.body?.data?.status === 'confirmed', join.body?.data?.status);

  const dup3 = await req('POST', `/api/zen-riders/rides/${rid}/join`, {}, mTok);
  ok('중복 참가 거부', dup3.body?.ok === false, dup3.body);

  const ci = await req('POST', `/api/zen-riders/rides/${rid}/checkin`,
    { lat: 37.526, lng: 126.924 }, mTok);
  ok('GPS 체크인 200', ci.status === 200, ci.status);

  const dup4 = await req('POST', `/api/zen-riders/rides/${rid}/checkin`,
    { lat: 37.526, lng: 126.924 }, mTok);
  ok('중복 체크인 거부', dup4.body?.ok === false, dup4.body);

  const att = await req('GET', `/api/zen-riders/rides/${rid}/attendance`, null, adminTok);
  ok('출석부 200', att.status === 200, att.status);
  ok('출석 1건+', (att.body?.data?.total ?? 0) >= 1, att.body?.data?.total);

  // S6: 라이딩 완료 → ZEN 포인트 증가
  console.log('\n[S6] 라이딩 완료 → ZEN 포인트');
  const me1 = await req('GET', '/api/auth/me', null, mTok);
  const zenBefore = me1.body?.data?.zen_points ?? 0;

  const complete = await req('POST', `/api/zen-riders/rides/${rid}/complete`,
    { distance_km: 40 }, adminTok);
  ok('라이딩 완료 200', complete.status === 200, complete.status);
  ok('completed=true', complete.body?.data?.completed === true, complete.body?.data);

  const me2 = await req('GET', '/api/auth/me', null, mTok);
  ok('ZEN 포인트 증가', (me2.body?.data?.zen_points ?? 0) > zenBefore,
    `before=${zenBefore} after=${me2.body?.data?.zen_points}`);
  ok('ride_count>=1', (me2.body?.data?.ride_count ?? 0) >= 1, me2.body?.data?.ride_count);

  // S7: 피드 → 좋아요 → 게시글 → 댓글
  console.log('\n[S7] 피드/게시판');
  const fp = await req('POST', '/api/zen-riders/feed', { content: '오늘 한강 라이딩 완주! 🚴' }, mTok);
  ok('피드 게시 200', fp.status === 200, fp.status);
  const fpid = fp.body?.data?.id;

  const flist = await req('GET', '/api/zen-riders/feed', null, mTok);
  ok('피드 목록 1건+', (flist.body?.data?.length ?? 0) >= 1, flist.body?.data?.length);

  const like = await req('POST', `/api/zen-riders/feed/${fpid}/like`, {}, adminTok);
  ok('좋아요 200', like.status === 200, like.status);
  ok('liked=true', like.body?.data?.liked === true, like.body?.data);

  const post = await req('POST', '/api/zen-riders/posts',
    { title: '이번 주 코스 추천', content: '한강 라이딩 추천합니다!', category: 'general' }, mTok);
  ok('게시글 200', post.status === 200, post.status);
  const postId = post.body?.data?.id;

  const cmt = await req('POST', `/api/zen-riders/posts/${postId}/comments`,
    { content: '좋아요!' }, adminTok);
  ok('댓글 200', cmt.status === 200, cmt.status);

  const pd = await req('GET', `/api/zen-riders/posts/${postId}`, null, mTok);
  ok('게시글 상세 200', pd.status === 200, pd.status);
  ok('댓글 1건+', (pd.body?.data?.comments?.length ?? 0) >= 1, pd.body?.data?.comments?.length);

  // S8: 클럽 격리
  console.log('\n[S8] 클럽 격리');
  const adminB = await req('POST', '/api/speed-club/members',
    { name: 'B관장', phone: '010-3333-0001', role: 'admin' }, SUPER);
  ok('clubB 어드민 200', adminB.status === 200, adminB.status);
  const bLogin = await req('POST', '/api/auth/login',
    { club_slug: 'speed-club', name: 'B관장', phone: '010-3333-0001' });
  const bTok = bLogin.body?.data?.token;

  const cross1 = await req('GET', '/api/speed-club/rides', null, mTok);
  ok('타클럽 라이딩 401', cross1.status === 401, cross1.status);

  const cross2 = await req('POST', '/api/speed-club/members',
    { name: '침투자', phone: '010-9999-0001' }, adminTok);
  ok('타클럽 회원등록 403', cross2.status === 403, cross2.status);

  const bFeed = await req('GET', '/api/speed-club/feed', null, bTok);
  const leaked = (bFeed.body?.data ?? []).some(f => (f.content || '').includes('한강'));
  ok('피드 격리', !leaked, bFeed.body?.data?.length);

  // S9: 통계
  console.log('\n[S9] 통계');
  const lb = await req('GET', '/api/zen-riders/members/leaderboard');
  ok('랭킹 200', lb.status === 200, lb.status);

  const stats = await req('GET', '/api/zen-riders/stats', null, mTok);
  ok('클럽통계 200', stats.status === 200, stats.status);
  ok('member_count>=1', (stats.body?.data?.member_count ?? 0) >= 1, stats.body?.data?.member_count);

  const pstat = await req('GET', '/api/platform/stats', null, SUPER);
  ok('플랫폼통계 200', pstat.status === 200, pstat.status);

  // 결과
  console.log('\n=== 결과 ===');
  console.log(`PASS: ${passed}  FAIL: ${failed}  총: ${passed + failed}`);
  if (failures.length) {
    console.log('\n실패:');
    failures.forEach(f => console.log('  -', f));
    process.exit(1);
  } else {
    console.log('\n✅ 전체 통과');
    process.exit(0);
  }
}

run().catch(e => { console.error('오류:', e); process.exit(1); });
