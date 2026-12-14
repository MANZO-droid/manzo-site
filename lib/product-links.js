// 금리 비교 화면의 "안내·가입 화면" 링크 (2026-12-14 각 금융회사 사이트에서 직접 확인)
// 금감원 자료에는 상품 주소가 없어 여기서 짝을 맞춘다.
// 상품 이름이 없으면(새 상품) 그 은행의 상품 목록으로, 저축은행은 홈페이지로 보낸다.

const kb = (c) => `https://obank.kbstar.com/quics?page=C016613&cc=b061496:b061645&isNew=N&prcode=DP0100${c}`;
const woori = (c) => `https://spot.wooribank.com/pot/Dream?withyou=PODEP0001&cc=c011240:c009166&PRD_CD=${c}&PRD_YN=Y`;
const hana = (p) => `https://www.kebhana.com/cont/mall/mall08/mall0801/${p}.jsp`;
const nh = (c) => `https://smartmarket.nonghyup.com/servlet/BFDCW1021R.view?psnFncWrsC=${c}`;
const ibk = (tm, pd) => `https://mybank.ibk.co.kr/uib/jsp/guest/ntr/ntr70/ntr7010/PNTR701000_i2.jsp?lncd=01&grcd=21&tmcd=${tm}&pdcd=${pd}`;
const sc = (id) => `https://www.standardchartered.co.kr/np/kr/pl/se/SavingDetail.jsp?id=${id}`;
const im = (dv, c) => `https://www.imbank.co.kr/fnp_ebz_31010_depo.act?deopDv=${dv}&pdCd=${c}`;
const busan = (c) => `https://www.busanbank.co.kr/ib20/mnu/FPMPDTDT0000001?FPCD=0010100${c}`;
const knDeposit = (c) => `https://www.knbank.co.kr/ib20/mnu/FPMDPT020104000?FNC_PRD_NO=0000${c}`;
const knSaving = (c) => `https://www.knbank.co.kr/ib20/mnu/FPMDPT020103000?FNC_PRD_NO=0000${c}`;
const gwangju = (c) => `https://www.kjbank.com/ib20/mnu/FPMDPTR030100?INBN_GDS_NO=DEP${c}`;
const kdb = (c) => `https://banking.kdb.co.kr/bp/BMDEWP01N10.act?_mnuId=IBFMFM0015&PRD_C=${c}`;
const kakao = (p) => `https://www.kakaobank.com/products/${p}`;
const kbank = (p) => `https://www.kbanknow.com/web/product/deposit/${p}`;
const toss = (p) => `https://www.tossbank.com/product-service/savings/${p}`;

// list: 상품을 못 찾았을 때 보낼 목록 화면 [예금, 적금]
const BANKS = {
  KB국민은행: { list: ['https://obank.kbstar.com/quics?page=C016613'], products: {
    'KB Star 정기예금': kb('0938'), 'KB 특★한 적금': kb('1566'), KB국민프리미엄적금: kb('0428'), KB내맘대로적금: kb('0821'), KB맑은하늘적금: kb('0942') } },
  // 신한은행·수협은행·제주은행은 상품마다 따로 열리는 주소가 없어 목록으로 보낸다
  신한은행: { list: ['https://bank.shinhan.com/index.jsp#020105040000', 'https://bank.shinhan.com/index.jsp#020105030000'], products: {} },
  Sh수협은행: { list: ['https://www.suhyup-bank.com/ib20/mnu/FPD00124'], products: {} },
  제주은행: { list: ['https://www.jejubank.co.kr/hmpg/prdGdnc/sid/mndp.do', 'https://www.jejubank.co.kr/hmpg/prdGdnc/sid/indp.do'], products: {} },
  우리은행: { list: ['https://spot.wooribank.com/pot/Dream?withyou=po', 'https://spot.wooribank.com/pot/Dream?withyou=PODEP0021'], products: {
    WON플러스예금: woori('P010002491'), WON적금: woori('P010002353'), 우리SUPER주거래적금: woori('P010000109') } },
  하나은행: { list: ['https://www.kebhana.com/cont/mall/mall08/mall0805/index.jsp'], products: {
    하나의정기예금: hana('mall080101/1479088_115126'), 내맘적금: hana('mall080102/1461831_115157'), '주거래하나 월복리적금': hana('mall080102/1455927_115157') } },
  NH농협은행: { list: ['https://smartmarket.nonghyup.com/servlet/BFDCW1011R.view'], products: {
    NH고향사랑기부예금: nh(10001196), NH내가Green초록세상예금: nh(10001113), NH올원e예금: nh(10001160), 'NH왈츠회전예금 II': nh(10000614),
    NH1934월복리적금: nh(10001011), NH고향사랑기부적금: nh(10001197), NH내가Green초록세상적금: nh(10001112), 'NH올원e 미니적금': nh(10001236), NH직장인월복리적금: nh(10000738) } },
  IBK기업은행: { list: ['https://mybank.ibk.co.kr/uib/jsp/guest/ntr/ntr70/ntr7010/PNTR701015_m.jsp', 'https://mybank.ibk.co.kr/uib/jsp/guest/ntr/ntr70/ntr7010/PNTR701010_m.jsp'], products: {
    IBK굴리기통장: ibk(131, '0142'), IBK더굴리기통장: ibk(131, '0130'), IBK평생한가족통장: ibk(131, '0121'),
    'IBK D-day적금': ibk(121, '0113'), IBK모으기통장: ibk(121, '0129'), IBK중기근로자우대적금: ibk(121, '0122'), IBK탄소제로적금: ibk(121, '0121') } },
  SC제일은행: { list: ['https://www.standardchartered.co.kr/np/kr/pl/et/InterestRateDeposit2P.jsp'], products: {
    'e-그린세이브예금': sc(2345), 퍼스트가계적금: sc(36) } },
  iM뱅크: { list: ['https://www.imbank.co.kr/fnp_ebz_31010_depo.act?deopDv=2', 'https://www.imbank.co.kr/fnp_ebz_31010_depo.act?deopDv=1'], products: {
    iM스마트예금: im(2, '10511008001278000'), iM함께예금: im(2, '10511008001166004'), iM함께적금: im(1, '10521001001166004') } },
  BNK부산은행: { list: ['https://www.busanbank.co.kr/ib20/mnu/FPMDPO012003001', 'https://www.busanbank.co.kr/ib20/mnu/FPMDPO012002001'], products: {
    '더(The) 레벨업 정기예금': busan(191), '더(The) 특판 정기예금': busan(160),
    'BNK내맘대로 적금': busan(175), 'Only One 주거래 우대적금': busan(204), '부산이라 좋다 Big적금': busan(198), '저탄소 실천 적금': busan(167), '펫 적금': busan(158) } },
  BNK경남은행: { list: ['https://www.knbank.co.kr/ib20/mnu/FPMDPT020104000', 'https://www.knbank.co.kr/ib20/mnu/FPMDPT020103000'], products: {
    BNK더조은정기예금: knDeposit('020177'), The든든예금: knDeposit('210872'), The파트너예금: knDeposit('211063'),
    'BNK 위더스자유적금': knSaving('202492'), BNK더조은자유적금: knSaving('020178'), 오늘도세이브적금: knSaving('209247'),
    '오면우대! 하면우대! 정기적금': knSaving('211818'), '주거래 프리미엄 적금': knSaving('203950'), '행복 DREAM 적금': knSaving('017123') } },
  광주은행: { list: ['https://www.kjbank.com/ib20/mnu/FPMDPTR030001'], products: {
    굿스타트예금: gwangju('20230209001'), 미즈월복리정기예금: gwangju('20110819001'), 스마트모아Dream정기예금: gwangju('20101101026'),
    VIP플러스적금: gwangju('20230906001'), 여행스케치_남도투어적금: gwangju('20220718001'), 해피라이프_여행스케치적금V: gwangju('20220520001') } },
  전북은행: { list: ['https://www.jbbank.co.kr/intr_smyr.act', 'https://www.jbbank.co.kr/eprd_egds.act'], products: {
    'JB 다이렉트적금(자유적립식)': 'https://www.jbbank.co.kr/gdnc_szmy_direct.act' } },
  한국산업은행: { list: ['https://banking.kdb.co.kr/bp/BMDEWP01N00.act?_mnuId=IBFMFM0015'], products: {
    'KDB 정기예금': kdb('100237000101'), 'KDB 기업정기적금': kdb('100239000101'), 'KDB 자유적금': kdb('100238000101') } },
  카카오뱅크: { list: [kakao('deposit'), kakao('savings')], products: {
    '카카오뱅크 정기예금': kakao('deposit'), '카카오뱅크 자유적금': kakao('savings'), '카카오뱅크 26주적금': kakao('26weeks'),
    '카카오뱅크 한달적금': kakao('m1savings'), '카카오뱅크 우리아이적금': kakao('childsavings'), '카카오뱅크 AI 목표적금': kakao('AiGoalSavings') } },
  케이뱅크: { list: ['https://www.kbanknow.com/web/product/info/list?tab=deposit'], products: {
    '내맘대로 이자받는 정기예금': kbank('flexible-interest-fixed'), '궁금한 적금': kbank('curious-saving'), '데굴데굴 농장': kbank('rolling-farm'),
    '마이키즈 적금': kbank('mykids-saving'), '주거래우대 자유적금': kbank('primary-saving'), '코드K 자유적금': kbank('codek-saving') } },
  토스뱅크: { list: [toss('time-deposit'), toss('savings-freedom')], products: {
    '토스뱅크 먼저 이자 받는 정기예금': toss('time-deposit'), '토스뱅크 원하는 날 만기되는 정기예금': toss('dday-deposit'),
    '토스뱅크 굴비 적금': toss('savings-gulbi'), '토스뱅크 아이 적금': toss('savings-teens'), '토스뱅크 자유 적금': toss('savings-freedom'), '토스뱅크 키워봐요 31일적금': toss('savings-rpg') } },
};

// 저축은행중앙회 "저축은행 찾기"에 실린 공식 홈페이지
const SAVINGS_BANKS = {
  'BNK저축은행': 'https://www.bnksb.com/',
  'CK저축은행': 'https://www.cksavingsbank.co.kr',
  'DH저축은행': 'https://www.dhsavingsbank.co.kr/',
  'HB저축은행': 'https://www.hbsb.co.kr/',
  'IBK저축은행': 'https://ibksb.co.kr/',
  'JT저축은행': 'https://www.jt-bank.co.kr/',
  'JT친애저축은행': 'https://www.jtchinae-bank.co.kr/',
  'KB저축은행': 'https://www.kbsavings.com/',
  'MS저축은행': 'https://www.mssb.co.kr/',
  'OK저축은행': 'https://www.oksavingsbank.com/',
  'OSB저축은행': 'https://www.osb.co.kr',
  '고려저축은행': 'https://www.goryosb.co.kr',
  '교보SBI저축은행': 'https://www.kyobosbi.com/',
  '국제저축은행': 'https://www.kukjebank.co.kr/',
  '금화저축은행': 'https://www.kuemhwabank.co.kr/',
  '남양저축은행': 'https://www.nybank.co.kr',
  '다올저축은행': 'https://www.daolsb.com',
  '대명상호저축은행': 'https://www.daemyungbank.co.kr/',
  '대백저축은행': 'https://www.debecbank.co.kr/',
  '대신저축은행': 'https://bank.daishin.com/',
  '대아상호저축은행': 'https://daeabank.com/',
  '대원저축은행': 'https://d-banks.co.kr/',
  '대한저축은행': 'https://www.daehanbank.co.kr',
  '더케이저축은행': 'https://www.thekbank.co.kr',
  '동양저축은행': 'https://www.dysbank.com/',
  '동원제일저축은행': 'https://dongwonjeilbank.kr/',
  '드림저축은행': 'https://www.dreamsb.com',
  '디비저축은행': 'https://www.idbsb.com/',
  '라온저축은행': 'https://www.raonsb.co.kr',
  '라인저축은행': 'https://www.linesb.co.kr',
  '머스트삼일저축은행': 'https://www.samilbank.co.kr/',
  '모아저축은행': 'https://www.moasb.co.kr/main.act',
  '민국저축은행': 'https://www.mkb.co.kr/',
  '바로저축은행': 'https://www.barosavings.com/',
  '부림저축은행': 'https://www.bulimbank.co.kr/',
  '삼정저축은행': 'https://www.samjungsavingsbank.co.kr/',
  '삼호저축은행': 'https://www.samhosb.co.kr',
  '상상인저축은행': 'https://www.sangsanginsb.com/',
  '상상인플러스저축은행': 'https://www.sangsanginplussb.com/',
  '세람저축은행': 'https://www.serambank.co.kr',
  '센트럴저축은행': 'https://www.centralbank.co.kr',
  '솔브레인저축은행': 'https://soulbrainsb.co.kr/',
  '스마트저축은행': 'https://www.smartbank.co.kr',
  '스카이저축은행': 'https://www.skysb.co.kr',
  '스타저축은행': 'https://www.estarbank.co.kr',
  '신한저축은행': 'https://www.shinhansavings.com/',
  '아산저축은행': 'https://www.asanbank.co.kr',
  '안국저축은행': 'https://www.angukbank.co.kr',
  '안양저축은행': 'https://www.anyangbank.co.kr/',
  '애큐온저축은행': 'https://www.acuonsb.co.kr',
  '에스앤티저축은행': 'https://www.hisntm.com',
  '엔에이치저축은행': 'https://www.nhsavingsbank.co.kr/',
  '영진저축은행': 'https://www.yjbank.co.kr/',
  '예가람저축은행': 'https://www.yegaramsb.co.kr',
  '오성저축은행': 'https://www.osungbank.co.kr',
  '오투저축은행': 'https://www.o2banking.com/',
  '우리금융저축은행': 'https://www.woorisavingsbank.com/',
  '우리저축은행': 'https://www.wooleebank.co.kr/',
  '웰컴저축은행': 'https://www.welcomebank.co.kr/',
  '유니온저축은행': 'https://www.kusb.co.kr/',
  '유안타저축은행': 'https://www.yuantasavings.co.kr',
  '융창저축은행': 'https://www.ycbank.co.kr/',
  '인성저축은행': 'https://www.insungsavingsbank.co.kr',
  '인천저축은행': 'https://www.inchonbank.co.kr/',
  '조은저축은행': 'https://www.choeunbank.com',
  '조흥저축은행': 'http://chbank.net/',
  '진주저축은행': 'https://www.jinjubank.net',
  '참저축은행': 'https://www.charmbank.co.kr',
  '청주저축은행': 'https://www.cheongjubank.com',
  '키움예스저축은행': 'https://www.kiwoomyesbank.com/',
  '키움저축은행': 'https://www.kiwoombank.com/',
  '페퍼저축은행': 'https://www.pepperbank.kr',
  '평택저축은행': 'https://www.ptbank.co.kr/',
  '푸른저축은행': 'https://www.prsb.co.kr',
  '하나저축은행': 'https://www.hanasavings.com/',
  '한국투자저축은행': 'https://sb.koreainvestment.com/',
  '한성저축은행': 'https://www.hsbank.co.kr/',
  '한화저축은행': 'https://www.hanwhasbank.com/',
  '흥국저축은행': 'https://www.hkbanking.co.kr',
};

// 증권사 발행어음 안내 화면과 공식 도메인
const SECURITIES = {
  한국투자증권: { page: 'https://securities.koreainvestment.com/main/mall/openptrade/_static/TF02mg000001.jsp?tab=2', domains: ['koreainvestment.com'] },
  미래에셋증권: { page: 'https://securities.miraeasset.com/hks/hks3001/r02.do', domains: ['miraeasset.com'] },
  KB증권: { page: 'https://www.kbsec.com/go.able?linkcd=m01090010', domains: ['kbsec.com'] },
  NH투자증권: { page: 'https://www.mynamuhbegin.com/issued-note', domains: ['mynamuhbegin.com', 'nhsec.com', 'nhqv.com'] },
  키움증권: { page: 'https://www.kiwoom.com/wm/bil/bd000/bilBdInfoView', domains: ['kiwoom.com'] },
  하나증권: { page: 'https://www.hanaw.com/main/finance/drownBill/NS_010100_P1.cmd', domains: ['hanaw.com'] },
  신한투자증권: { page: 'https://www.shinhansec.com/siw/wealth-management/bond-rp/580304/view.do', domains: ['shinhansec.com'] },
  삼성증권: { page: 'https://www.samsungpop.com/ux/kor/finance/bill/trade/billGuide.do', domains: ['samsungpop.com'] },
  메리츠증권: { page: 'https://home.imeritz.com/', domains: ['imeritz.com', 'moumevent.com'] },
};

const squash = (s) => String(s || '').replace(/\s+/g, '');
const bare = (s) => squash(s).replace(/\([^()]*\)/g, '');

function bankLink(group, company, product, kind) {
  if (group === 'savingsbank') {
    const url = SAVINGS_BANKS[company];
    return url ? { linkUrl: url, linkType: 'home' } : {};
  }
  const bank = BANKS[company];
  if (!bank) return {};
  const names = Object.keys(bank.products);
  // 괄호까지 같은 이름을 먼저 찾고, 없으면 괄호 설명을 뺀 이름으로 찾는다
  const hit = names.find((n) => squash(n) === squash(product)) || names.find((n) => squash(n) === bare(product));
  if (hit) return { linkUrl: bank.products[hit], linkType: 'product' };
  return { linkUrl: bank.list[kind === '적금' ? bank.list.length - 1 : 0], linkType: 'list' };
}

// 저장된 출처가 증권사 공식 화면이면 그대로, 기사나 첫 화면이면 그 증권사의 발행어음 안내 화면으로 보낸다
function noteLink(company, sourceUrl) {
  const sec = SECURITIES[company];
  if (!sec) return {};
  let u = null;
  try { u = new URL(sourceUrl); } catch (e) { /* 주소가 없거나 잘못됨 */ }
  const official = !!u && u.protocol === 'https:' && sec.domains.some((d) => u.hostname === d || u.hostname.endsWith('.' + d));
  if (official && u.pathname !== '/') return { linkUrl: sourceUrl, linkType: 'product' };
  return { linkUrl: sec.page, linkType: official ? 'product' : 'company' };
}

module.exports = { bankLink, noteLink, BANKS, SAVINGS_BANKS, SECURITIES };
