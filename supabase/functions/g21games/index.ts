// pinned: the bundler's npm cache broke on the 2.120.0 tarballs, and 2.119.2
// is the last release that bundles cleanly (same API surface we use)
import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const sb = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
// separate client for password sign-in (needs an anon key, not service role)
const sbAuth = createClient(
  SUPABASE_URL,
  Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } }
);
const ORIGIN = SUPABASE_URL.replace(/\/$/, "") + "/functions/v1/g21games";
// where the SPA lives (set G21_SITE_URL in the function secrets when the domain changes)
// every link the app hands out (mini games, invites, game URLs) is built from
// this, so it has to be the domain the app is actually served on
const SITE = (Deno.env.get("G21_SITE_URL") ?? "https://21clubs.site")
  .replace(/\/$/, "")
  // one origin only: www and the apex are separate browser storages, so a pay
  // page on www would send the player back to a wallet with no session
  .replace("://www.", "://");

// the operator panel: password-change links are built from this origin. the
// panel lives inside the main site now (21clubs.site/21clubsadmin) - the old
// Vercel host is dead, so a leftover secret pointing at it is ignored
const PANEL = (() => {
  const raw = (Deno.env.get("G21_PANEL_URL") ?? "").replace(/\/$/, "");
  if (raw && raw.indexOf("vercel.app") < 0) return raw;
  return SITE + "/21clubsadmin";
})();
// every panel password change is approved by this mailbox, whatever admin asked
const ADMIN_PASS_MAIL_TO = "rraj8530251@gmail.com";

// ---------------- rewards & deposits ----------------
const DOWN_APP_REWARD = 28; // "Add to Desktop" bonus, paid once per player
const SIGNUP_BONUS = 55; // new account welcome credit, paid once per player
// deposit page methods (names and limits mirror the real site's UPI-QR method)
const PAY_TYPES = [
  {
    payID: 2,
    payTypeID: 0,
    payName: "UPI-QR",
    paySysName: "UPI-QR",
    payNameUrl: "https://ossimg.91admin123admin.com/91club/payNameIcon/payNameIcon_20250715161734pry4.png",
    payNameUrl2: "https://ossimg.91admin123admin.com/91club/payNameIcon/payNameIcon2_20250715161734gmel.png",
    minPrice: 100.0,
    maxPrice: 10000.0,
    scope: "",
    typeName: "UPI-QR",
    typeNameCode: 0,
    sysCategoryId: 1,
    maxRechargeRifts: 0.0,
    minRechargeRifts: 0.0,
    sort: 100,
    vipRechargeRate: 0.0,
    quickConfig: [100, 500, 1000, 5000, 10000].map((amount) => ({
      amount,
      giftValue: 0.0
    })),
    hasArUpiPay: true
  },
  {
    payID: 13,
    payTypeID: 0,
    payName: "UPI2-QR",
    paySysName: "UPI2-QR",
    payNameUrl: "https://ossimg.91admin123admin.com/91club/payNameIcon/payNameIcon_20250715161734pry4.png",
    payNameUrl2: "https://ossimg.91admin123admin.com/91club/payNameIcon/payNameIcon2_20250715161734gmel.png",
    minPrice: 100.0,
    maxPrice: 2000.0,
    scope: "",
    typeName: "UPI2-QR",
    typeNameCode: 0,
    sysCategoryId: 1,
    maxRechargeRifts: 0.0,
    minRechargeRifts: 0.0,
    sort: 50,
    vipRechargeRate: 0.0,
    quickConfig: [100, 500, 1000, 2000].map((amount) => ({
      amount,
      giftValue: 0.0
    })),
    hasArUpiPay: true
  },
  {
    payID: 11,
    payTypeID: 0,
    payName: "USDT-TRC20",
    paySysName: "USDT-TRC20",
    payNameUrl: "https://proossimg.admin-broadcast.com/lotto/1004/1048/other/061130635-580-file_20261030181130635.webp",
    payNameUrl2: "https://proossimg.admin-broadcast.com/lotto/1004/1048/other/061132749-581-file_20261030181132749.webp",
    minPrice: 10,
    maxPrice: 100000,
    scope: "",
    typeName: "USDT",
    typeNameCode: 9205,
    sysCategoryId: 11,
    // no "+2%" badge: a USDT deposit pays exactly 103 per USDT
    maxRechargeRifts: 0.0,
    minRechargeRifts: 0.0,
    sort: 21,
    vipRechargeRate: 0,
    quickConfig: [10, 50, 100, 500, 1000, 5000, 10000, 20000, 30000, 50000, 80000, 100000].map((amount) => ({
      amount,
      giftValue: 0.0
    })),
    hasArUpiPay: false
  },
  {
    payID: 110,
    payTypeID: 0,
    payName: "USDT-BEP20",
    paySysName: "USDT-BEP20",
    payNameUrl: "https://proossimg.admin-broadcast.com/lotto/1004/1048/other/061153045-582-file_20261030181153045.webp",
    payNameUrl2: "https://proossimg.admin-broadcast.com/lotto/1004/1048/other/061155044-583-file_20261030181155044.webp",
    minPrice: 10,
    maxPrice: 100000,
    scope: "",
    typeName: "USDT",
    typeNameCode: 9205,
    sysCategoryId: 11,
    // no "+2%" badge: a USDT deposit pays exactly 103 per USDT
    maxRechargeRifts: 0.0,
    minRechargeRifts: 0.0,
    sort: 20,
    vipRechargeRate: 0,
    quickConfig: [10, 50, 100, 500, 1000, 5000, 10000, 20000, 30000, 50000].map((amount) => ({
      amount,
      giftValue: 0.0
    })),
    hasArUpiPay: false
  }
];
const PAY_CHANNELS = [
  {
    payTypeID: 26001,
    payID: 2,
    payName: "UPI-QR",
    paySysName: "UPI-QR",
    miniPrice: 100.0,
    maxPrice: 10000.0,
    scope: "100|500|1000|5000|10000",
    paySendUrl: "",
    parameters: "",
    startTime: "00:00",
    endTime: "23:59",
    rechargeRifts: 0.0,
    giftRechargeLevel: "",
    c2cUnitAmount: 0,
    quickConfig: JSON.stringify(
      [100, 500, 1000, 5000, 10000].map((a) => ({
        Amount: a,
        GiftType: 1,
        GiftValue: 0.0
      }))
    ),
    random: 0.0,
    sort: 10000,
    offerSupportedDevices: "",
    delayedRewardDays: 0,
    payInfoSwitch: 0,
    newRechargeRiftRate: 0.0,
    quickConfigList: [100, 500, 1000, 5000, 10000].map((amount) => ({
      rechargeAmount: amount,
      giftAmount: 0.0
    })),
    userRechargeLevelGift: null,
    vipRechargeRate: 0.0,
    serviceFeeRate: 0.0,
    isPayInfoEffective: false,
    payInfoFieldList: [],
    isPayInfoAutoFill: true
  },
  {
    payTypeID: 26001,
    payID: 13,
    payName: "UPI2-QR",
    paySysName: "UPI2-QR",
    miniPrice: 100.0,
    maxPrice: 2000.0,
    scope: "100|500|1000|2000",
    paySendUrl: "",
    parameters: "",
    startTime: "00:00",
    endTime: "23:59",
    rechargeRifts: 0.0,
    giftRechargeLevel: "",
    c2cUnitAmount: 0,
    quickConfig: JSON.stringify(
      [100, 500, 1000, 2000].map((a) => ({
        Amount: a,
        GiftType: 1,
        GiftValue: 0.0
      }))
    ),
    random: 0.0,
    sort: 9000,
    offerSupportedDevices: "",
    delayedRewardDays: 0,
    payInfoSwitch: 0,
    newRechargeRiftRate: 0.0,
    quickConfigList: [100, 500, 1000, 2000].map((amount) => ({
      rechargeAmount: amount,
      giftAmount: 0.0
    })),
    userRechargeLevelGift: null,
    vipRechargeRate: 0.0,
    serviceFeeRate: 0.0,
    isPayInfoEffective: false,
    payInfoFieldList: [],
    isPayInfoAutoFill: true
  },
  {
    payTypeID: 10626,
    payID: 11,
    payName: "USDT-3",
    paySysName: "USDT-3",
    miniPrice: 10,
    maxPrice: 100000,
    scope: "10|50|100|500|1000|5000|10000|20000|30000|50000|80000|100000",
    paySendUrl: "https://api.kachayun.com",
    parameters: "",
    startTime: "00:00",
    endTime: "23:59",
    rechargeRifts: 0.02,
    giftRechargeLevel: "",
    c2cUnitAmount: 0,
    quickConfig: JSON.stringify([
        { Amount: 10, GiftType: 1, GiftValue: 0 },
        { Amount: 50, GiftType: 1, GiftValue: 0 },
        { Amount: 100, GiftType: 1, GiftValue: 0 },
        { Amount: 500, GiftType: 1, GiftValue: 0 },
        { Amount: 1000, GiftType: 1, GiftValue: 0 },
        { Amount: 5000, GiftType: 1, GiftValue: 0 },
        { Amount: 10000, GiftType: 1, GiftValue: 0 },
        { Amount: 20000, GiftType: 1, GiftValue: 0 },
        { Amount: 30000, GiftType: 1, GiftValue: 0 },
        { Amount: 50000, GiftType: 1, GiftValue: 0 },
        { Amount: 80000, GiftType: 1, GiftValue: 0 },
        { Amount: 100000, GiftType: 1, GiftValue: 0 }
    ]),
    random: 0,
    sort: 6,
    offerSupportedDevices: "",
    delayedRewardDays: 0,
    payInfoSwitch: 0,
    newRechargeRiftRate: 0.02,
    quickConfigList: [
      { rechargeAmount: 10, giftAmount: 0 },
      { rechargeAmount: 50, giftAmount: 0 },
      { rechargeAmount: 100, giftAmount: 0 },
      { rechargeAmount: 500, giftAmount: 0 },
      { rechargeAmount: 1000, giftAmount: 0 },
      { rechargeAmount: 5000, giftAmount: 0 },
      { rechargeAmount: 10000, giftAmount: 0 },
      { rechargeAmount: 20000, giftAmount: 0 },
      { rechargeAmount: 30000, giftAmount: 0 },
      { rechargeAmount: 50000, giftAmount: 0 },
      { rechargeAmount: 80000, giftAmount: 0 },
      { rechargeAmount: 100000, giftAmount: 0 }
    ],
    userRechargeLevelGift: null,
    vipRechargeRate: 0,
    serviceFeeRate: 0,
    isPayInfoEffective: false,
    payInfoFieldList: [],
    isPayInfoAutoFill: true
  },
  {
    payTypeID: 10729,
    payID: 11,
    payName: "USDT-4",
    paySysName: "USDT-4",
    miniPrice: 10,
    maxPrice: 100000,
    scope: "10|50|100|500|1000|5000|10000|20000|30000|50000|80000|100000",
    paySendUrl: "https://unipay.open-api.mobi",
    parameters: "",
    startTime: "00:00",
    endTime: "23:59",
    rechargeRifts: 0.02,
    giftRechargeLevel: "",
    c2cUnitAmount: 0,
    quickConfig: JSON.stringify([
        { Amount: 10, GiftType: 1, GiftValue: 0 },
        { Amount: 50, GiftType: 1, GiftValue: 0 },
        { Amount: 100, GiftType: 1, GiftValue: 0 },
        { Amount: 500, GiftType: 1, GiftValue: 0 },
        { Amount: 1000, GiftType: 1, GiftValue: 0 },
        { Amount: 5000, GiftType: 1, GiftValue: 0 },
        { Amount: 10000, GiftType: 1, GiftValue: 0 },
        { Amount: 20000, GiftType: 1, GiftValue: 0 },
        { Amount: 30000, GiftType: 1, GiftValue: 0 },
        { Amount: 50000, GiftType: 1, GiftValue: 0 },
        { Amount: 80000, GiftType: 1, GiftValue: 0 },
        { Amount: 100000, GiftType: 1, GiftValue: 0 }
    ]),
    random: 0,
    sort: 5,
    offerSupportedDevices: "",
    delayedRewardDays: 0,
    payInfoSwitch: 0,
    newRechargeRiftRate: 0.02,
    quickConfigList: [
      { rechargeAmount: 10, giftAmount: 0 },
      { rechargeAmount: 50, giftAmount: 0 },
      { rechargeAmount: 100, giftAmount: 0 },
      { rechargeAmount: 500, giftAmount: 0 },
      { rechargeAmount: 1000, giftAmount: 0 },
      { rechargeAmount: 5000, giftAmount: 0 },
      { rechargeAmount: 10000, giftAmount: 0 },
      { rechargeAmount: 20000, giftAmount: 0 },
      { rechargeAmount: 30000, giftAmount: 0 },
      { rechargeAmount: 50000, giftAmount: 0 },
      { rechargeAmount: 80000, giftAmount: 0 },
      { rechargeAmount: 100000, giftAmount: 0 }
    ],
    userRechargeLevelGift: null,
    vipRechargeRate: 0,
    serviceFeeRate: 0,
    isPayInfoEffective: false,
    payInfoFieldList: [],
    isPayInfoAutoFill: true
  },
  {
    payTypeID: 12142,
    payID: 11,
    payName: "USDT(TRC20)-5",
    paySysName: "USDT(TRC20)-5",
    miniPrice: 10,
    maxPrice: 50000,
    scope: "10|50|100|500|1000|5000|10000|20000|30000|50000",
    paySendUrl: "https://api.66wlt.cc",
    parameters: "",
    startTime: "00:00",
    endTime: "23:59",
    rechargeRifts: 0.02,
    giftRechargeLevel: "",
    c2cUnitAmount: 0,
    quickConfig: JSON.stringify([
        { Amount: 10, GiftType: 1, GiftValue: 0 },
        { Amount: 50, GiftType: 1, GiftValue: 0 },
        { Amount: 100, GiftType: 1, GiftValue: 0 },
        { Amount: 500, GiftType: 1, GiftValue: 0 },
        { Amount: 1000, GiftType: 1, GiftValue: 0 },
        { Amount: 5000, GiftType: 1, GiftValue: 0 },
        { Amount: 10000, GiftType: 1, GiftValue: 0 },
        { Amount: 20000, GiftType: 1, GiftValue: 0 },
        { Amount: 30000, GiftType: 1, GiftValue: 0 },
        { Amount: 50000, GiftType: 1, GiftValue: 0 }
    ]),
    random: 0,
    sort: 4,
    offerSupportedDevices: "",
    delayedRewardDays: 0,
    payInfoSwitch: 0,
    newRechargeRiftRate: 0.02,
    quickConfigList: [
      { rechargeAmount: 10, giftAmount: 0 },
      { rechargeAmount: 50, giftAmount: 0 },
      { rechargeAmount: 100, giftAmount: 0 },
      { rechargeAmount: 500, giftAmount: 0 },
      { rechargeAmount: 1000, giftAmount: 0 },
      { rechargeAmount: 5000, giftAmount: 0 },
      { rechargeAmount: 10000, giftAmount: 0 },
      { rechargeAmount: 20000, giftAmount: 0 },
      { rechargeAmount: 30000, giftAmount: 0 },
      { rechargeAmount: 50000, giftAmount: 0 }
    ],
    userRechargeLevelGift: null,
    vipRechargeRate: 0,
    serviceFeeRate: 0,
    isPayInfoEffective: false,
    payInfoFieldList: [],
    isPayInfoAutoFill: true
  },
  {
    payTypeID: 12295,
    payID: 110,
    payName: "USDT(BEP20)-5",
    paySysName: "USDT(BEP20)-5",
    miniPrice: 10,
    maxPrice: 50000,
    scope: "10|50|100|500|1000|5000|10000|20000|30000|50000",
    paySendUrl: "https://api.66wlt.cc",
    parameters: "",
    startTime: "00:00",
    endTime: "23:59",
    rechargeRifts: 0.02,
    giftRechargeLevel: "",
    c2cUnitAmount: 0,
    quickConfig: JSON.stringify([
        { Amount: 10, GiftType: 1, GiftValue: 0 },
        { Amount: 50, GiftType: 1, GiftValue: 0 },
        { Amount: 100, GiftType: 1, GiftValue: 0 },
        { Amount: 500, GiftType: 1, GiftValue: 0 },
        { Amount: 1000, GiftType: 1, GiftValue: 0 },
        { Amount: 5000, GiftType: 1, GiftValue: 0 },
        { Amount: 10000, GiftType: 1, GiftValue: 0 },
        { Amount: 20000, GiftType: 1, GiftValue: 0 },
        { Amount: 30000, GiftType: 1, GiftValue: 0 },
        { Amount: 50000, GiftType: 1, GiftValue: 0 }
    ]),
    random: 0,
    sort: 0,
    offerSupportedDevices: "",
    delayedRewardDays: 0,
    payInfoSwitch: 0,
    newRechargeRiftRate: 0.02,
    quickConfigList: [
      { rechargeAmount: 10, giftAmount: 0 },
      { rechargeAmount: 50, giftAmount: 0 },
      { rechargeAmount: 100, giftAmount: 0 },
      { rechargeAmount: 500, giftAmount: 0 },
      { rechargeAmount: 1000, giftAmount: 0 },
      { rechargeAmount: 5000, giftAmount: 0 },
      { rechargeAmount: 10000, giftAmount: 0 },
      { rechargeAmount: 20000, giftAmount: 0 },
      { rechargeAmount: 30000, giftAmount: 0 },
      { rechargeAmount: 50000, giftAmount: 0 }
    ],
    userRechargeLevelGift: null,
    vipRechargeRate: 0,
    serviceFeeRate: 0,
    isPayInfoEffective: false,
    payInfoFieldList: [],
    isPayInfoAutoFill: true
  }
];

// ---------------- USDT deposit channel ----------------
// main's local USDT section: the TRC20 address shown in the QR plus the
// pending-order shape the recharge pages read back. There is no on-chain
// gateway on this tenant, so a USDT submit credits the wallet the same way
// UPI-QR does.
// ₹ per USDT the recharge dialog prints (main's GetUserInfo uRate; the two
// USDT tabs' number-pay converter multiplies the USDT quantity by this)
const USDT_INR_RATE = 103;
// receiving addresses (public keys only -- never a private key in here). A
// chain whose address is missing or malformed stays closed, because printing a
// bad address would send the payer's money nowhere.
const USDT_TRC_ADDRESS = "TM7UbgcngDHZneK4j4verYK3ehPsE3tCsU";
const USDT_BEP_ADDRESS = "0xd0183809106ae2d8dbfbbfc0eb68089516d1f191";
const USDT_TRC_CONTRACT = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"; // USDT TRC20 (6 decimals)
const USDT_BEP_CONTRACT = "0x55d398326f99059fF775485246999027B3197955"; // USDT BEP20 (18 decimals)
const TRON_ADDR_RE = /^T[1-9A-HJ-NP-Za-km-z]{33}$/;
const EVM_ADDR_RE = /^0x[0-9a-fA-F]{40}$/;
type UsdtNet = {
  key: string;
  code: string;
  name: string;
  payId: number;
  address: string;
  type: number;
};
const USDT_NETS: UsdtNet[] = [
  { key: "trc20", code: "TRC20", name: "Tron (TRC20)", payId: 11, address: USDT_TRC_ADDRESS, type: 36 },
  { key: "bep20", code: "BEP20", name: "Binance (BEP20)", payId: 110, address: USDT_BEP_ADDRESS, type: 37 }
];
const usdtNet = (payId: number): UsdtNet | null =>
  USDT_NETS.find((n) => n.payId === Number(payId)) || null;
const usdtNetReady = (n: UsdtNet | null): boolean =>
  !!n && (n.key === "trc20" ? TRON_ADDR_RE.test(n.address) : EVM_ADDR_RE.test(n.address));
const usdtNetsReady = (): UsdtNet[] => USDT_NETS.filter((n) => usdtNetReady(n));
// the pending-order shape still keys off these two names
const USDT_ADDRESS = USDT_TRC_ADDRESS;
const USDT_TYPE = 36; // TRC20 network code (main's localUsdtlist entry)
const USDT_NAME = "Tron (TRC20)";
// the main site's complete bank list, verbatim: exact bankIDs (non-contiguous,
// 1..145 plus 1001..1045), exact name casing, and the IFSC 4-letter prefix each
// bank autocompletes on (empty where the main site ships none, and duplicated
// across regional banks — SBIN, PUNB, BARB, ... — which is what makes the main
// site's withdraw picker open its "choose a bank" radio dialog). Sourced from
// agra91.com's GetBankList.
const MAIN_BANKS: { id: number; name: string; ifsc: string }[] = [
  { id: 16, name: "Bank of Baroda", ifsc: "BARB" },
  { id: 15, name: "Union Bank of India", ifsc: "UBIN" },
  { id: 14, name: "Central Bank of India", ifsc: "CBIN" },
  { id: 13, name: "Yes Bank", ifsc: "YESB" },
  { id: 12, name: "HDFC Bank", ifsc: "HDFC" },
  { id: 11, name: "Karnataka Bank", ifsc: "KARB" },
  { id: 10, name: "Standard Chartered Bank", ifsc: "SCBL" },
  { id: 9, name: "IDBI Bank", ifsc: "IBKL" },
  { id: 8, name: "Bank of India", ifsc: "BKID" },
  { id: 7, name: "Punjab National Bank", ifsc: "PUNB" },
  { id: 6, name: "ICICI Bank", ifsc: "ICIC" },
  { id: 5, name: "Canara Bank", ifsc: "CNRB" },
  { id: 4, name: "Kotak Mahindra Bank", ifsc: "KKBK" },
  { id: 3, name: "State Bank of India", ifsc: "SBIN" },
  { id: 2, name: "Indian Bank", ifsc: "IDIB" },
  { id: 1, name: "Axis Bank", ifsc: "UTIB" },
  { id: 17, name: "FEDERAL BANK", ifsc: "FDRL" },
  { id: 18, name: "Syndicate Bank", ifsc: "SYNB" },
  { id: 22, name: "Citibank India", ifsc: "CITI" },
  { id: 26, name: "Bandhan Bank", ifsc: "BDBL" },
  { id: 27, name: "Indusind Bank", ifsc: "INDB" },
  { id: 31, name: "India Post Payments Bank", ifsc: "IPOS" },
  { id: 32, name: "Corporation Bank", ifsc: "CORP" },
  { id: 33, name: "City Union Bank", ifsc: "CIUB" },
  { id: 34, name: "Karur Vysya Bank", ifsc: "KVBL" },
  { id: 35, name: "Tamilnad Mercantile Bank", ifsc: "TMBL" },
  { id: 36, name: "Allahabad Bank", ifsc: "ALLA" },
  { id: 37, name: "varachha co-operative bank", ifsc: "VARA" },
  { id: 38, name: "Meghalaya Rural Bank", ifsc: "MRBK" },
  { id: 39, name: "AU Small Finance Bank", ifsc: "AUBL" },
  { id: 40, name: "Lakshmi Vilas Bank", ifsc: "LAVB" },
  { id: 41, name: "South Indian Bank", ifsc: "SIBL" },
  { id: 45, name: "State Bank of Hyderabad", ifsc: "SBHY" },
  { id: 46, name: "Gp parsik bank", ifsc: "GPPX" },
  { id: 47, name: "Kerala Gramin Bank", ifsc: "KLGB" },
  { id: 48, name: "RBL Bank", ifsc: "RATN" },
  { id: 49, name: "Dhanlaxmi Bank", ifsc: "DLXB" },
  { id: 51, name: "TJSB Bank", ifsc: "TJSB" },
  { id: 53, name: "Purvanchal bank", ifsc: "PUNB" },
  { id: 54, name: "Sarva Haryana Gramin Bank", ifsc: "HGBK" },
  { id: 56, name: "Fino Payments Bank", ifsc: "FINO" },
  { id: 57, name: "Saraswat Cooperative Bank", ifsc: "SRCB" },
  { id: 66, name: "Telangana Grameena Bank", ifsc: "TSAB" },
  { id: 60, name: "andhra pragathi grameena bank", ifsc: "APGB" },
  { id: 61, name: "rajasthan marudhara gramin bank", ifsc: "RMGB" },
  { id: 62, name: "Abhyudaya bank", ifsc: "ABHY" },
  { id: 63, name: "ujjivan small finance bank", ifsc: "UJSB" },
  { id: 67, name: "capital small finance bank", ifsc: "CLBL" },
  { id: 68, name: "Mizoram Rural Bank", ifsc: "MRBK" },
  { id: 69, name: "Andhra Pradesh Grameena Vikas Bank", ifsc: "APGV" },
  { id: 70, name: "Karnataka Vikas Grameena Bank", ifsc: "KVGB" },
  { id: 72, name: "Madhya Bihar Gramin Bank", ifsc: "MBGX" },
  { id: 73, name: "NSDL Payments Bank", ifsc: "NSPB" },
  { id: 74, name: "ESAF Small Finance Bank", ifsc: "ESMF" },
  { id: 75, name: "Himachal Pradesh state cooperative bank", ifsc: "HPSC" },
  { id: 76, name: "Maharashtra state cooperative bank", ifsc: "MSCB" },
  { id: 77, name: "ORIENTAL BANK OF COMMERCE", ifsc: "ORBC" },
  { id: 78, name: "nainital bank", ifsc: "NTBL" },
  { id: 80, name: "Jharkhand Rajya Gramin Bank", ifsc: "SBIN" },
  { id: 81, name: "jio payments bank", ifsc: "JIOP" },
  { id: 82, name: "MAHARASHTRA GRAMIN BANK", ifsc: "MAHG" },
  { id: 84, name: "Uttarakhand Gramin Bank", ifsc: "SBIN" },
  { id: 87, name: "Himachal Pradesh Gramin Bank", ifsc: "SBIN" },
  { id: 89, name: "RAJKOT NAGARIK SAHAKARI BANK LTD", ifsc: "RNSB" },
  { id: 90, name: "North East small financial bank", ifsc: "NESF" },
  { id: 91, name: "Catholic syrian bank", ifsc: "CSBK" },
  { id: 92, name: "Fincare small finance bank", ifsc: "FINC" },
  { id: 93, name: "Baroda Uttar Pradesh Gramin Bank", ifsc: "BARB" },
  { id: 94, name: "Dhanalakshmi bank", ifsc: "DLXB" },
  { id: 97, name: "Saurashtra gramin bank", ifsc: "SRCB" },
  { id: 98, name: "Baroda Rajasthan kshetriya gramin bank", ifsc: "BARB" },
  { id: 100, name: "Jana small finance bank", ifsc: "JSFB" },
  { id: 102, name: "Dena Gujarat Gramin Bank", ifsc: "BKDN" },
  { id: 103, name: "Chaitanya Godavari Grameena Bank", ifsc: "CBIN" },
  { id: 104, name: "SVC BANK", ifsc: "SVCB" },
  { id: 105, name: "Bharat cooperative bank", ifsc: "BCBM" },
  { id: 106, name: "The Surat District Co-Op. Bank Ltd.", ifsc: "SDCB" },
  { id: 108, name: "The Kalupur Commercial Co-operative Bank", ifsc: "KCCB" },
  { id: 111, name: "Tripura Gramin Bank", ifsc: "TRGB" },
  { id: 112, name: "Zila Sahakari Bank Ltd Bareilly", ifsc: "ZSBL" },
  { id: 113, name: "ARYAVART Bank", ifsc: "ARYB" },
  { id: 114, name: "Development credit Bank", ifsc: "DCBL" },
  { id: 116, name: "Sarva UP Gramin Bank", ifsc: "PUNB" },
  { id: 119, name: "Vijaya Bank", ifsc: "VIJB" },
  { id: 120, name: "United Bank of India", ifsc: "UTBI" },
  { id: 121, name: "State Bank of Bikaner And Jaipur", ifsc: "SBBJ" },
  { id: 122, name: "Shri Janata Sahakari Bank LTD", ifsc: "JSBP" },
  { id: 123, name: "Rajgurunagar Sahakari Bank", ifsc: "RJSB" },
  { id: 124, name: "FEDERAL NEO BANK JUPITER", ifsc: "FDRL" },
  { id: 125, name: "CHHATTISGARH RAJYA GRAMIN BANK", ifsc: "SBIN" },
  { id: 126, name: "Apna Sahakari Bank", ifsc: "APBL" },
  { id: 128, name: "Bangiya Gramin Vikash Bank", ifsc: "UTBI" },
  { id: 129, name: "Assam Gramin Vikash Bank", ifsc: "SBIN" },
  { id: 132, name: "Punjab Gramin Bank", ifsc: "PUNB" },
  { id: 133, name: "Assam gramin bikash bank", ifsc: "SBIN" },
  { id: 134, name: "Karnataka Gramin Bank", ifsc: "PKGB" },
  { id: 135, name: "SURYODAY SMALL FINANCE BANK LIMITED", ifsc: "SURY" },
  { id: 136, name: "Utkarsh Small Finance Bank", ifsc: "UTKS" },
  { id: 137, name: "The Meghalaya Co-operative Apex Bank", ifsc: "MCAB" },
  { id: 138, name: "UTTAR BIHAR GRAMIN BANK", ifsc: "SBIN" },
  { id: 139, name: "STATE BANK OF TRAVANCORE", ifsc: "SBTR" },
  { id: 140, name: "SHIVALIK SMALL FIHANCE BANK", ifsc: "SHBK" },
  { id: 141, name: "DAKSHIN BIHIR GRAMIN BANK", ifsc: "SBIN" },
  { id: 144, name: "manipur rural bank", ifsc: "SBIN" },
  { id: 145, name: "State bank of patiala", ifsc: "STBP" },
  { id: 1001, name: "BARODA GUJARAT GRAMIN BANK", ifsc: "BKDG" },
  { id: 1003, name: "vasai vikas sahakari", ifsc: "VASV" },
  { id: 1004, name: "paschim banga gramin bank", ifsc: "SBIN" },
  { id: 1006, name: "VISHAPATNAM co-operative bank", ifsc: "VCOB" },
  { id: 1007, name: "Samarth Sahakari Bank Ltd", ifsc: "SMCB" },
  { id: 1008, name: "uttarbanga kshetriya gramin bank", ifsc: "SBIN" },
  { id: 1009, name: "janata sahakari bank ltd", ifsc: "JSBP" },
  { id: 1015, name: "Post Office Savings Bank", ifsc: "IPOS" },
  { id: 1016, name: "SBM Bank India", ifsc: "SBIN" },
  { id: 20, name: "Bank of maharashtra", ifsc: "MAHB" },
  { id: 1010, name: "PRATHAMA Up Gramin Bank", ifsc: "PUNB" },
  { id: 1019, name: "State Bank of Mysore", ifsc: "SBMY" },
  { id: 1020, name: "BARODA U.P BANK", ifsc: "BARB" },
  { id: 1021, name: "PURVANCHAL GRAMIN BANK", ifsc: "PUNB" },
  { id: 1022, name: "The Varachha Co-operative Bank Ltd.,Surat", ifsc: "VARA" },
  { id: 1023, name: "State Bank Of Mauritius Ltd", ifsc: "STCB" },
  { id: 1025, name: "Kallappanna Awade Janata Bank", ifsc: "KAJB" },
  { id: 1028, name: "HIMACHAL PARDESH STATE COOPERATIVE BANK", ifsc: "HPSC" },
  { id: 1029, name: "Pratham Bank", ifsc: "PUNB" },
  { id: 1030, name: "Oisha Gramya bank", ifsc: "SBIN" },
  { id: 1031, name: "KDCC BANK", ifsc: "KDCB" },
  { id: 1032, name: "The Hasti Coop Bank", ifsc: "HCBL" },
  { id: 30, name: "EQUITAS SMALL FINANCE BANK LIMITED", ifsc: "" },
  { id: 24, name: "IDFC FIRST BANK LTD", ifsc: "IDFB" },
  { id: 28, name: "JAMMU AND KASHMIR BANK LIMITED", ifsc: "" },
  { id: 1036, name: "DOMBIVLI NAGARI SAHAKARI BANK LIMITED", ifsc: "" },
  { id: 23, name: "Indian Overseas Bank", ifsc: "IOBA" },
  { id: 52, name: "Punjab and Sind Bank", ifsc: "" },
  { id: 1014, name: "JK Grameen Bank", ifsc: "" },
  { id: 42, name: "Bassein catholic cooperative Bank", ifsc: "" },
  { id: 95, name: "Cosmos Cooperative Bank Ltd", ifsc: "" },
  { id: 55, name: "Ahmedabad District CoOperative Bank", ifsc: "" },
  { id: 1033, name: "District CoOperative Central Bank Ltd", ifsc: "" },
  { id: 127, name: "GS Mahanagar CoOp Bank Ltd", ifsc: "" },
  { id: 1018, name: "Jind central CoOP Bank", ifsc: "" },
  { id: 131, name: "Kangra Central Cooperative Bank Ltd", ifsc: "" },
  { id: 88, name: "Krishna District CoOperative Central Bank Ltd.", ifsc: "" },
  { id: 117, name: "New India CoOperative Bank", ifsc: "" },
  { id: 1013, name: "ABHYUDAYA COOP BANK LTD", ifsc: "" },
  { id: 118, name: "NKGSB Cooperative Bank Ltd.", ifsc: "" },
  { id: 110, name: "Prime cooperative Bank", ifsc: "" },
  { id: 71, name: "The Ahmedabad merchantile coop bank Ltd", ifsc: "" },
  { id: 1011, name: "the gayatri cooperative urban bank", ifsc: "" },
  { id: 1002, name: "The Gujarat State Cooperative Bank Limited", ifsc: "" },
  { id: 1040, name: "DEOGIRI NAGARI SAHAKARI BANK", ifsc: "" },
  { id: 43, name: "AIRTEL PAYMENTS BANK LIMITED", ifsc: "AIRP" },
  { id: 1045, name: "Slice Small Finance Bank", ifsc: "" },
];
// the main site returns this exact logo URL for every bank row; the recharge
// dialog's img directive falls back to its slot icon when it does not load
const MAIN_BANK_LOGO = "https://ossimg.91admin123admin.com/91club";
// credit a deposit: wallet + referral bonus via the g21_deposit RPC, then
// stamp the fresh row with its order number. Shared by Recharge, the local
// and the third-party recharge submits so every channel books identically
async function doDeposit(
  phone: string,
  amount: number,
  payId: number,
  utr: string
): Promise<
  | { ok: false; err: { code: number; msg: string; data: null } }
  | {
      ok: true;
      orderNo: string;
      balance: number;
      referralBonus: boolean;
      bonusAmount: number;
    }
> {
  if (amount < 10)
    return { ok: false, err: { code: 1, msg: "Minimum deposit is ₹10", data: null } };
  if (amount > 100000)
    return {
      ok: false,
      err: { code: 1, msg: "Maximum deposit is ₹100000", data: null }
    };
  const res: any = await sb.rpc("g21_deposit", {
    p_phone: phone,
    p_amount: amount
  });
  if (res.error)
    return { ok: false, err: { code: 1, msg: res.error.message, data: null } };
  const out = res.data || {};
  if (out.ok === false)
    return { ok: false, err: { code: 1, msg: out.error || "deposit failed", data: null } };
  const nowTs = new Date();
  const p2 = (n: number) => String(n).padStart(2, "0");
  const stamp =
    String(nowTs.getFullYear()) +
    p2(nowTs.getMonth() + 1) +
    p2(nowTs.getDate()) +
    p2(nowTs.getHours()) +
    p2(nowTs.getMinutes()) +
    p2(nowTs.getSeconds());
  const orderNo = "RC" + stamp + Math.random().toString(36).slice(2, 12).toUpperCase();
  // only the fresh row still has no order number, so this never rewrites
  // an earlier deposit's order
  await sb
    .from("g21_deposits")
    .update({ order_no: orderNo, pay_id: payId, utr: utr || "", state: 1 })
    .eq("phone", phone)
    .is("order_no", null);
  return {
    ok: true,
    orderNo,
    balance: Number(out.balance ?? 0),
    referralBonus: !!out.referralBonus,
    bonusAmount: Number(out.bonusAmount ?? 0)
  };
}
// the pending-order view every recharge dialog reads back: addTime1 is the
// order's 30-minute payment window and serverTime is "now", so the client's
// countdown (addTime1 - serverTime) runs down like on the main site. The
// UPI-QR tab scans upiAccount, the USDT tabs print the recharge address.
const PENDING_WINDOW_MS = 30 * 60000;
// one receiving VPA per UPI channel: UPI-QR and UPI2-QR take their transfers
// on different handles, so the QR / order pages must print the channel's own ID
const UPI_VPAs: Record<number, string> = {
  2: "BHARATPE2V0G0H3S2X81527@unitype",
  13: "8294533597.wallet@phonepe"
};
const UPI_VPA = UPI_VPAs[2];
const isUpiPayId = (payId: number) => payId === 2 || payId === 13;
const upiVpaOf = (payId: number) => UPI_VPAs[Number(payId)] || UPI_VPA;
// Owner-editable receiving details (Settings -> Deposit information). The
// constants above are the shipped defaults; the panel writes overrides into
// g21_admin_settings and the recharge pages read the live value from here.
// Every UPI / USDT order is handed the same live value, so editing one field
// changes the QR and the order page together.
const DEPOSIT_DEFAULTS = {
  upi1: "BHARATPE2V0G0H3S2X81527@unitype",
  upi2: "8294533597.wallet@phonepe",
  trc: "TM7UbgcngDHZneK4j4verYK3ehPsE3tCsU",
  bep: "0xd0183809106ae2d8dbfbbfc0eb68089516d1f191"
};
let DEPOSIT = { ...DEPOSIT_DEFAULTS };
let DEPOSIT_AT = 0;
function applyDepositInfo() {
  UPI_VPAs[2] = DEPOSIT.upi1;
  UPI_VPAs[13] = DEPOSIT.upi2;
  USDT_NETS[0].address = DEPOSIT.trc;
  USDT_NETS[1].address = DEPOSIT.bep;
}
async function loadDepositInfo(force = false) {
  if (!force && Date.now() - DEPOSIT_AT < 10000) return DEPOSIT;
  try {
    const { data, error } = await sb
      .from("g21_admin_settings")
      .select("key, value")
      .in("key", ["deposit_upi1", "deposit_upi2", "deposit_usdt_trc", "deposit_usdt_bep"]);
    if (error) throw error;
    const byKey = new Map(((data || []) as any[]).map((r) => [String(r.key), r.value]));
    const val = (k: string, d: string) => {
      const raw = byKey.get(k);
      const v = typeof raw === "string" ? raw : raw && typeof raw === "object" ? String((raw as any).v ?? "") : "";
      return v || d;
    };
    DEPOSIT = {
      upi1: val("deposit_upi1", DEPOSIT_DEFAULTS.upi1),
      upi2: val("deposit_upi2", DEPOSIT_DEFAULTS.upi2),
      trc: val("deposit_usdt_trc", DEPOSIT_DEFAULTS.trc),
      bep: val("deposit_usdt_bep", DEPOSIT_DEFAULTS.bep)
    };
    DEPOSIT_AT = Date.now();
    applyDepositInfo();
  } catch (e) {
    console.error("deposit info unavailable", e);
  }
  return DEPOSIT;
}
// Site build stamp the player pages poll: any settings save bumps it and every
// open tab reloads onto the new configuration within a minute.
let SITE_BUILD = "20261127h";
let SITE_BUILD_AT = 0;
async function siteBuild(force = false) {
  if (!force && Date.now() - SITE_BUILD_AT < 5000) return SITE_BUILD;
  try {
    const { data } = await sb
      .from("g21_admin_settings")
      .select("value")
      .eq("key", "site_build")
      .maybeSingle();
    const raw = (data as any)?.value;
    const v = typeof raw === "string" ? raw : String(raw?.v ?? raw?.value ?? "");
    if (v) SITE_BUILD = v;
    SITE_BUILD_AT = Date.now();
  } catch (e) {}
  return SITE_BUILD;
}
async function bumpSiteBuild() {
  const v = String(Date.now());
  const { error } = await sb
    .from("g21_admin_settings")
    .upsert({ key: "site_build", value: v }, { onConflict: "key" });
  if (error) console.error("site build bump failed", error);
  SITE_BUILD = v;
  SITE_BUILD_AT = Date.now();
  return v;
}
function pendingOrderView(
  orderNo: string,
  amount: number,
  created: Date,
  payId: number,
  utr = "",
  usdtQty = 0
): any {
  const now = new Date();
  const v: any = {
    orderNo,
    orderNumber: orderNo,
    rechargeNumber: orderNo,
    token: orderNo,
    amount,
    price: amount,
    orderAmount: amount,
    payAmount: amount,
    payID: payId,
    upiAccount: upiVpaOf(payId),
    transferUTR: utr,
    addTime: fmtTime(created),
    addTime1: fmtTime(new Date(created.getTime() + PENDING_WINDOW_MS)),
    serverTime: fmtTime(now),
    groupID: 0
  };
  if (payId === 11 || payId === 110) {
    const n = usdtNet(payId)!;
    v.usdtType = n.type;
    v.usdtId = n.payId === 110 ? 2 : 1;
    v.bankName = n.name;
    v.rechargeAddress = n.address;
    v.usdtAmount = usdtQty;
    v.transferOutAddress = utr;
    // every chain we can receive on, main tab first: the hosted pay page shows
    // them as tabs and a payer on the other chain is still matched
    v.networks = usdtNetsReady().map((x) => ({
      code: x.code,
      name: x.name,
      address: x.address
    }));
    v.supportNetworks = v.networks.map((x: any) => x.code);
  }
  return v;
}
// open a pending ("To Be Paid") deposit row without crediting anything yet:
// wallet money only moves when the UTR is submitted or the order is confirmed
async function createPendingDeposit(phone: string, amount: number, payId: number, utr = "", usdtQty = 0) {
  const now = new Date();
  const p2 = (n: number) => String(n).padStart(2, "0");
  const stamp =
    String(now.getFullYear()) + p2(now.getMonth() + 1) + p2(now.getDate()) +
    p2(now.getHours()) + p2(now.getMinutes()) + p2(now.getSeconds());
  const orderNo = "RC" + stamp + Math.random().toString(36).slice(2, 12).toUpperCase();
  const { data: row, error } = await sb
    .from("g21_deposits")
    .insert({ phone, amount, state: 0, pay_id: payId, order_no: orderNo, created_at: now.toISOString(), utr: utr || "", usdt_qty: usdtQty || 0 })
    .select("*")
    .single();
  if (error) return { ok: false as const, err: { code: 1, msg: "DB: " + error.message, data: null } };
  return { ok: true as const, row: row as any };
}
// settle a pending deposit: credit the wallet through the same RPC path as a
// normal deposit (referral bonus included), then flip the row to completed
async function settleDeposit(
  phone: string,
  orderNo: string,
  utr = ""
): Promise<{ code: number; msg: string; data: any }> {
  const { data: row } = await sb
    .from("g21_deposits")
    .select("id, state, amount")
    .eq("phone", phone)
    .eq("order_no", orderNo)
    .maybeSingle();
  if (!row) return { code: 1, msg: "Order not found", data: null };
  const st = Number((row as any).state);
  if (st === 1)
    return { code: 0, msg: "Succeed", data: { success: true, orderNo, already: true } };
  // state 2 (Failed) stays re-submittable like on the main site: the UTR can be
  // corrected and the order settled after all
  if (st !== 0 && st !== 2) return { code: 1, msg: "This order can no longer be completed", data: null };
  const res: any = await sb.rpc("g21_deposit_settle", { p_phone: phone, p_order: orderNo });
  if (res.error) return { code: 1, msg: res.error.message, data: null };
  const out = res.data || {};
  if (out.ok === false) return { code: 1, msg: out.error || "Deposit failed", data: null };
  if (utr) await sb.from("g21_deposits").update({ utr }).eq("id", Number((row as any).id));
  return {
    code: 0,
    msg: "Succeed",
    data: {
      success: true,
      orderNo,
      utr,
      balance: Number(out.balance ?? 0),
      referralBonus: !!out.referralBonus,
      bonusAmount: Number(out.bonusAmount ?? 0)
    }
  };
}
// the user reports the payment (UTR / USDT transfer / "I have paid"): record
// the proof and keep the order "To Be Paid" -- nothing is credited until the
// operator approves the order in the admin panel (which runs the settle RPC)
async function submitDepositProof(
  phone: string,
  orderNo: string,
  utr = "",
  kind = "utr"
): Promise<{ code: number; msg: string; data: any }> {
  const { data: row } = await sb
    .from("g21_deposits")
    .select("id, state")
    .eq("phone", phone)
    .eq("order_no", orderNo)
    .maybeSingle();
  if (!row) return { code: 1, msg: "Order not found", data: null };
  const st = Number((row as any).state);
  if (st === 1)
    return { code: 0, msg: "Succeed", data: { success: true, orderNo, utr, already: true } };
  if (st !== 0 && st !== 2) return { code: 1, msg: "This order can no longer be completed", data: null };
  const patch: any = { state: 0, proof_at: new Date().toISOString(), proof_kind: kind };
  if (utr) patch.utr = utr;
  const { error } = await sb.from("g21_deposits").update(patch).eq("id", Number((row as any).id));
  if (error) {
    // the partial unique index on utr is what decides a same-second race: two
    // accounts submitting one reference at once -- only the first write lands
    const msg = String((error as any).message || "");
    if ((error as any).code === "23505" || /duplicate key|g21_deposits_utr_uq/i.test(msg))
      return { code: 1, msg: "This UTR has already been used", data: null };
    return { code: 1, msg, data: null };
  }
  return { code: 0, msg: "Succeed", data: { success: true, orderNo, utr, review: true } };
}
// cancel a still-pending deposit: nothing was credited, so closing it just
// flips the row 0 -> 6 (Cancelled)
async function cancelDeposit(phone: string, orderNo: string) {
  const { data: up } = await sb
    .from("g21_deposits")
    .update({ state: 6 })
    .eq("phone", phone)
    .eq("order_no", orderNo)
    .eq("state", 0)
    .select("id");
  return !!(up && up.length);
}
// open a pending order for a channel. Every request gets a fresh order: a
// player may start another deposit while an earlier one is still "To Be Paid"
// (the old "complete it first" rule is gone), on every channel.
async function openOrCreatePendingOrder(
  phone: string,
  amount: number,
  payId: number,
  utr = "",
  usdtQty = 0
): Promise<{ err: any; view: null } | { err: null; view: any; orderNo: string; created: boolean }> {
  const made = await createPendingDeposit(phone, amount, payId, utr, usdtQty);
  if (!made.ok) return { err: made.err, view: null };
  return {
    err: null,
    created: true,
    orderNo: String(made.row.order_no),
    view: pendingOrderView(
      String(made.row.order_no),
      Number(made.row.amount),
      new Date(made.row.created_at),
      payId,
      String(made.row.utr || ""),
      Number(made.row.usdt_qty || 0)
    )
  };
}

// ---------------- automatic USDT settlement ----------------
// Both chains pay into our own addresses, so the transfer itself is the proof:
// the payer sends the exact USDT quantity the order asks for inside its
// 30-minute window, the watcher finds that transfer on the chain and credits
// the wallet. Nothing is credited from a hash the payer types in, so a fake or
// reused hash cannot move money. A transfer that matches no open order is kept
// for support (help@21clubs.site) and never credited silently.
const USDT_PAY_GRACE_MS = 45 * 60000; // a late transfer still counts
const USDT_LOOKBACK_MS = 6 * 3600000; // never look further back than this
const USDT_SCAN_GAP_MS = 7000; // at most one chain scan per gap
const TRONGRID = "https://api.trongrid.io";
const BSC_RPCS = [
  "https://bsc-rpc.publicnode.com",
  "https://1rpc.io/bnb",
  "https://bsc-dataseed.binance.org",
  "https://bsc-dataseed1.binance.org"
];
type ChainPay = { net: string; txid: string; from: string; qty: number; at: number };

async function bscRpc(method: string, params: any[]): Promise<any> {
  let last = "";
  for (const rpc of BSC_RPCS) {
    try {
      const r = await fetch(rpc, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(9000)
      });
      if (!r.ok) {
        last = "http " + r.status;
        continue;
      }
      const j = await r.json();
      if (j?.error) {
        last = JSON.stringify(j.error).slice(0, 140);
        continue;
      }
      return j?.result;
    } catch (e) {
      last = String((e as any)?.message || e).slice(0, 140);
    }
  }
  throw new Error("bsc rpc failed: " + last);
}

// confirmed USDT TRC20 transfers into our address (TronGrid, no key needed)
async function tronTransfers(addr: string, sinceMs: number): Promise<ChainPay[]> {
  const out: ChainPay[] = [];
  let fp = "";
  for (let page = 0; page < 5; page++) {
    const qs =
      "only_confirmed=true&limit=200&order_by=block_timestamp,asc" +
      "&min_timestamp=" + Math.max(0, Math.floor(sinceMs)) +
      "&contract_address=" + USDT_TRC_CONTRACT +
      (fp ? "&fingerprint=" + encodeURIComponent(fp) : "");
    let j: any = null;
    try {
      const r = await fetch(`${TRONGRID}/v1/accounts/${addr}/transactions/trc20?${qs}`, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(9000)
      });
      if (!r.ok) {
        console.error("trongrid", r.status, (await r.text()).slice(0, 200));
        break;
      }
      j = await r.json();
    } catch (e) {
      console.error("trongrid err", String(e).slice(0, 200));
      break;
    }
    const rows: any[] = Array.isArray(j?.data) ? j.data : [];
    for (const t of rows) {
      if (String(t?.to || "") !== addr) continue;
      if (String(t?.type || "") !== "Transfer") continue;
      const dec = Number(t?.token_info?.decimals ?? 6);
      out.push({
        net: "trc20",
        txid: String(t.transaction_id),
        from: String(t.from || ""),
        qty: Number(t.value) / Math.pow(10, dec),
        at: Number(t.block_timestamp)
      });
    }
    fp = String(j?.meta?.fingerprint || "");
    if (!fp || rows.length < 200) break;
  }
  return out;
}

// USDT BEP20 transfers into our address, straight from a public BSC node
async function bepTransfers(
  addr: string,
  cursor: number | null,
  sinceMs: number
): Promise<{ rows: ChainPay[]; cursor: number }> {
  const tip = Number(await bscRpc("eth_blockNumber", []));
  const latest = tip - 1; // one block behind the head
  if (!Number.isFinite(latest) || latest <= 0) return { rows: [], cursor: cursor || 0 };
  // first run (or after a long quiet spell) starts at the order's own age;
  // afterwards the stored block cursor keeps every scan small
  const backBlocks = Math.ceil((Date.now() - sinceMs) / 1500) + 60;
  const from =
    cursor && cursor > 0 && latest - cursor < 40000
      ? cursor + 1
      : Math.max(1, latest - Math.min(backBlocks, 6000));
  const rows: ChainPay[] = [];
  const topic = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
  const toTopic = "0x000000000000000000000000" + addr.toLowerCase().replace(/^0x/, "");
  const stamps = new Map<number, number>();
  for (let b = from; b <= latest; b += 2000) {
    const end = Math.min(latest, b + 1999);
    const logs =
      (await bscRpc("eth_getLogs", [
        {
          address: USDT_BEP_CONTRACT,
          topics: [topic, null, toTopic],
          fromBlock: "0x" + b.toString(16),
          toBlock: "0x" + end.toString(16)
        }
      ])) || [];
    for (const l of logs) {
      const bn = parseInt(String(l.blockNumber), 16);
      let ts = stamps.get(bn);
      if (ts === undefined) {
        const blk = await bscRpc("eth_getBlockByNumber", ["0x" + bn.toString(16), false]);
        ts = Number(parseInt(String(blk?.timestamp || "0x0"), 16)) * 1000;
        stamps.set(bn, ts);
      }
      let qty = 0;
      try {
        qty = Number(BigInt(String(l.data || "0x0"))) / 1e18;
      } catch {
        continue;
      }
      rows.push({
        net: "bep20",
        txid: String(l.transactionHash),
        from: "0x" + String(l.topics?.[1] || "").slice(26),
        qty,
        at: ts
      });
    }
  }
  return { rows, cursor: latest };
}

// match chain transfers to open orders and credit the wallet. One transfer can
// only ever credit one order (the claim below is a single conditional update
// plus a unique index on the hash), and one order can only ever take one
// transfer. A transfer nobody ordered is stored for support and never credited.
async function matchUsdtPays(pays: ChainPay[], open: any[]): Promise<number> {
  const seen = new Set<string>();
  const taken = new Set<number>();
  pays.sort((a, b) => a.at - b.at);
  let credited = 0;
  for (const p of pays) {
    const txKey = p.net + ":" + p.txid;
    if (seen.has(txKey)) continue;
    seen.add(txKey);
    if (!(p.qty > 0)) continue;
    const want = p.net === "trc20" ? 11 : 110;
    const pick = open
      .map((o: any, i: number) => ({ o, i }))
      .filter(({ o, i }) => {
        if (taken.has(i)) return false;
        if (Math.abs(Number(o.usdt_qty) - p.qty) >= 1e-9) return false;
        const c = new Date(o.created_at).getTime();
        return p.at >= c - 120000 && p.at <= c + USDT_PAY_GRACE_MS;
      })
      // the payer's own order is the newest one inside the window, and the tab
      // they paid from is a strong hint: prefer the order opened on that chain
      .sort((a, b) => {
        const an = Number(a.o.pay_id) === want ? 0 : 1;
        const bn = Number(b.o.pay_id) === want ? 0 : 1;
        if (an !== bn) return an - bn;
        return new Date(b.o.created_at).getTime() - new Date(a.o.created_at).getTime();
      })[0];
    if (!pick) {
      // money arrived that no open order asked for (wrong amount, or an order
      // that has already closed): keep it for support, credit nothing
      const net = usdtNet(want);
      const { error } = await sb.from("g21_usdt_unmatched").upsert(
        {
          net: p.net,
          txid: p.txid,
          from_addr: p.from,
          to_addr: net?.address || "",
          amount: p.qty,
          paid_at: new Date(p.at).toISOString(),
          note: "no open order for this amount"
        },
        { onConflict: "net,txid", ignoreDuplicates: true }
      );
      if (error) console.error("usdt unmatched", error.message);
      continue;
    }
    const { data: claim, error } = await sb
      .from("g21_deposits")
      .update({
        chain_net: p.net,
        chain_tx: p.txid,
        chain_amount: p.qty,
        chain_at: new Date(p.at).toISOString(),
        fail_reason: null
      })
      .eq("id", Number(pick.o.id))
      .is("chain_tx", null)
      .select("id");
    if (error) {
      console.error("usdt claim", error.message);
      continue;
    }
    if (!claim?.length) continue;
    taken.add(pick.i);
    const res: any = await sb.rpc("g21_deposit_settle", {
      p_phone: pick.o.phone,
      p_order: pick.o.order_no
    });
    if (res.error || res.data?.ok === false) {
      console.error("usdt settle", pick.o.order_no, res.error?.message || res.data?.error);
      continue;
    }
    credited++;
    console.log(
      "usdt credited", pick.o.order_no, pick.o.phone, p.net, p.txid, p.qty, "->", res.data?.balance
    );
    await sb.from("g21_usdt_unmatched").delete().eq("net", p.net).eq("txid", p.txid);
  }
  return credited;
}

// one pass over both chains. Safe to call from anywhere (page poll, recharge
// dialog poll, pg_cron): a row-level gate keeps it to one scan per few seconds
// and claiming a transfer is a single conditional update, so a payment can only
// ever be credited once.
async function watchUsdt(): Promise<{ scanned: boolean; credited: number }> {
  const gate = await sb.rpc("g21_usdt_scan_claim", { p_gap_ms: USDT_SCAN_GAP_MS });
  if (gate.error) {
    console.error("usdt gate", gate.error.message);
    return { scanned: false, credited: 0 };
  }
  if (gate.data === null || gate.data === undefined) return { scanned: false, credited: 0 };
  const cursor = Number(gate.data) || null;
  if (!usdtNetsReady().length) return { scanned: false, credited: 0 };
  const { data: rows } = await sb
    .from("g21_deposits")
    .select("id, phone, order_no, amount, usdt_qty, pay_id, created_at, state, proof_at")
    .in("pay_id", [11, 110])
    .in("state", [0, 2])
    .is("chain_tx", null)
    .gte("created_at", new Date(Date.now() - USDT_LOOKBACK_MS).toISOString())
    .order("created_at", { ascending: true })
    .limit(300);
  const open = (rows || []).filter((o: any) => Number(o.usdt_qty) > 0);
  if (!open.length) {
    // nothing to match: park the BSC cursor at the head so the next order only
    // scans the blocks that came after it
    const bep = usdtNet(110);
    if (usdtNetReady(bep)) {
      try {
        const tip = Number(await bscRpc("eth_blockNumber", []));
        if (tip > 0) await sb.rpc("g21_usdt_scan_set_block", { p_block: tip - 1 });
      } catch {
        /* the next scan retries */
      }
    }
    return { scanned: false, credited: 0 };
  }
  const oldest = Math.min(...open.map((o: any) => new Date(o.created_at).getTime()));
  const since = Math.max(oldest - 120000, Date.now() - USDT_LOOKBACK_MS);
  const jobs: Promise<any>[] = [];
  const trc = usdtNet(11);
  const bep = usdtNet(110);
  if (usdtNetReady(trc))
    jobs.push(
      tronTransfers(trc!.address, since).catch((e) => {
        console.error("tron scan", String(e).slice(0, 200));
        return [];
      })
    );
  if (usdtNetReady(bep))
    jobs.push(
      bepTransfers(bep!.address, cursor, since).catch((e) => {
        console.error("bep scan", String(e).slice(0, 200));
        return { rows: [], cursor: cursor || 0 };
      })
    );
  const results = await Promise.all(jobs);
  const pays: ChainPay[] = [];
  let nextCursor = cursor || 0;
  for (const r of results) {
    if (Array.isArray(r)) pays.push(...r);
    else if (r && Array.isArray(r.rows)) {
      pays.push(...r.rows);
      nextCursor = Number(r.cursor) || nextCursor;
    }
  }
  if (nextCursor) await sb.rpc("g21_usdt_scan_set_block", { p_block: nextCursor });
  const credited = await matchUsdtPays(pays, open);
  // an order whose window (plus grace) ended with no chain payment is failed:
  // the pay page then offers the appeal address instead of a countdown. The
  // update re-checks chain_tx, so an order credited just above is left alone.
  const now = Date.now();
  for (const o of open as any[]) {
    if (o.proof_at) continue;
    if (now < new Date(o.created_at).getTime() + USDT_PAY_GRACE_MS) continue;
    await sb
      .from("g21_deposits")
      .update({ state: 2, fail_reason: "no payment received" })
      .eq("id", Number(o.id))
      .eq("state", 0)
      .is("chain_tx", null)
      .is("proof_at", null);
  }
  return { scanned: true, credited };
}

// ---------------- deterministic draws (stateless) ----------------
// The draw for an issue is a hash of the game code and issue number, so a result
// can be worked out ahead of time from the code (predictable by design).
function drawSeed(code: string, seq: number): number {
  const base = code + "#" + seq;
  // draws made before this instant keep the seed the site already published, so
  // numbers that are on screen do not change retroactively; every later period
  // is keyed with the server-only salt below and cannot be worked out from the
  // sequence number, which is what kept the old FNV-only seed cheat-able
  if (!DRAW_SALT || seq < seqAt(code, DRAW_SALT_FROM)) return hashStr(base);
  return hashStr(DRAW_SALT + "|" + base) ^ hashStr(base + "|" + DRAW_SALT);
}
const INTERVALS: Record<string, number> = {
  "30S": 0.5, "1M": 1, "3M": 3, "5M": 5, "10M": 10
};
const families: Record<string, string[]> = {
  WinGo: ["WinGo_30S", "WinGo_1M", "WinGo_3M", "WinGo_5M", "WinGo_10M"],
  TrxWinGo: ["TrxWinGo_1M", "TrxWinGo_3M", "TrxWinGo_5M", "TrxWinGo_10M"],
  K3: ["K3_1M", "K3_3M", "K3_5M", "K3_10M"],
  Bingo18: ["Bingo18_1M"],
  D5: ["D5_1M", "D5_3M", "D5_5M", "D5_10M"],
  MotoRace: ["MotoRace_1M"]
};
function familyOf(code: string): string | null {
  for (const [fam, codes] of Object.entries(families))
    if (codes.includes(code)) return fam;
  return null;
}
function intervalMin(code: string): number {
  return INTERVALS[code.split("_")[1]] ?? 1;
}
function seqAt(code: string, ts: number): number {
  return Math.floor(ts / (intervalMin(code) * 60000));
}
function issueNo(code: string, seq: number): string {
  const d = new Date(seq * intervalMin(code) * 60000);
  const ymd = d.toISOString().slice(0, 10).replace(/-/g, "");
  return ymd + String(seq).padStart(8, "0");
}
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
// The draw salt never leaves the server: it sits in g21_secrets, a table the
// browser roles cannot read, so a player can replay every formula in the app
// and still not know one future number.
let DRAW_SALT = "";
let DRAW_SALT_AT = 0;
// the cut-over is a fixed instant in the past of the deploy, so every period
// from here on is salted and the ones already published stay on the old seed
const DRAW_SALT_FROM = Date.parse("2026-11-28T03:30:00Z");
// the 4D draw is keyed by IST calendar day, so its cut-over is the same day
const DRAW_SALT_FROM_DAY = "2026-11-28";
async function loadDrawSalt() {
  if (DRAW_SALT && Date.now() - DRAW_SALT_AT < 300000) return DRAW_SALT;
  try {
    const { data, error } = await sb
      .from("g21_secrets")
      .select("salt")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    let salt = String((data as any)?.salt || "");
    if (!salt) {
      salt = Array.from(crypto.getRandomValues(new Uint8Array(24)))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      await sb.from("g21_secrets").insert({ salt });
    }
    DRAW_SALT = salt;
    DRAW_SALT_AT = Date.now();
  } catch (e) {
    // no negative caching: the next call retries, and while the salt is missing
    // drawFor() would fall back to the public seed, so the lottery endpoints
    // refuse to answer instead (see the check in Deno.serve)
    console.error("draw salt unavailable", e);
  }
  return DRAW_SALT;
}
function rand(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function drawFor(code: string, seq: number) {
  const fam = familyOf(code) || "WinGo";
  const rnd = rand(drawSeed(code, seq));
  if (fam === "K3" || fam === "Bingo18") {
    const a = Math.floor(rnd() * 6) + 1,
      b = Math.floor(rnd() * 6) + 1,
      c = Math.floor(rnd() * 6) + 1;
    return { number: "", premium: String(a) + String(b) + String(c), color: "", sum: a + b + c, digits: [a, b, c] };
  }
  if (fam === "MotoRace") {
    // the live draw is a full 1..10 finishing order, winner first
    const order = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return {
      number: "",
      premium: order.join(","),
      color: "",
      sum: 0,
      digits: [order[0]]
    };
  }
  if (fam === "D5") {
    const digits = Array.from({ length: 5 }, () => Math.floor(rnd() * 10));
    return {
      number: "",
      premium: digits.join(""),
      color: "",
      sum: digits.reduce((x, y) => x + y, 0),
      digits
    };
  }
  const d = Math.floor(rnd() * 10);
  const color =
    d === 0 ? "red,violet" : d === 5 ? "green,violet" : d % 2 === 1 ? "green" : "red";
  return { number: String(d), premium: String(d), color, sum: d, digits: [d] };
}
function colorsOf(d: number): string[] {
  if (d === 0) return ["red", "violet"];
  if (d === 5) return ["green", "violet"];
  return d % 2 === 1 ? ["green"] : ["red"];
}
// The owner may override the draw of an open round (custom result). Builds the
// same result shape drawFor produces, but from the owner's value.
function customDraw(code: string, result: string): any | null {
  const fam = familyOf(code) || "WinGo";
  // 4D: four digits; the round still draws at its scheduled time, on these digits
  if (code === "4D" || fam === "4D") {
    if (!/^\d{4}$/.test(result)) return null;
    const digits = result.split("").map(Number);
    return { number: result, premium: result, color: "", sum: digits.reduce((x, y) => x + y, 0), digits };
  }
  // MotoRace: the finishing order, 10 distinct bikes 1..10 (the panel sends the
  // winner first, then the rest of the draw)
  if (fam === "MotoRace") {
    const parts = result.split(",").map(Number);
    if (parts.length !== 10) return null;
    const seen = new Set(parts);
    if (seen.size !== 10 || parts.some((n) => !Number.isInteger(n) || n < 1 || n > 10)) return null;
    return { number: "", premium: parts.join(","), color: "", sum: 0, digits: parts };
  }
  if (fam === "K3" || fam === "Bingo18") {
    const m = /^(\d),(\d),(\d)$/.exec(result);
    if (!m) return null;
    const a = Number(m[1]), b = Number(m[2]), c = Number(m[3]);
    return { number: "", premium: result, color: "", sum: a + b + c, digits: [a, b, c] };
  }
  if (fam === "D5") {
    if (!/^\d{5}$/.test(result)) return null;
    const digits = result.split("").map(Number);
    return { number: "", premium: result, color: "", sum: digits.reduce((x, y) => x + y, 0), digits };
  }
  if (!/^\d$/.test(result)) return null;
  const d = Number(result);
  const color = d === 0 ? "red,violet" : d === 5 ? "green,violet" : d % 2 === 1 ? "green" : "red";
  return { number: String(d), premium: String(d), color, sum: d, digits: [d] };
}

// ---------------- auto-lowest (house-favoured) outcomes ----------------
// When the owner turns auto-lowest on, every round settles on the candidate
// outcome that pays the least money across the bets actually placed on it --
// number, colour, big/small and parity markets all count. The chosen value is
// frozen in g21_auto_results the first time settlement needs it, so every
// player and every later feed read agrees on the same draw. An operator
// override always wins over auto-lowest (and the panel blocks overrides while
// auto-lowest is on).
const AUTO_CACHE = new Map<string, string>();
const AUTO_CODE_AT = new Map<string, number>();
const AUTO_CODE_N = new Map<string, number>();
let AUTO_ON = false;
let AUTO_AT = 0;
async function loadAutoState(force = false) {
  if (!force && Date.now() - AUTO_AT < 5000) return AUTO_ON;
  try {
    const { data, error } = await sb.from("game_state").select("auto_lowest").maybeSingle();
    if (error) throw error;
    AUTO_ON = !!(data as any)?.auto_lowest;
    AUTO_AT = Date.now();
  } catch (e) {
    console.error("auto state unavailable", e);
  }
  return AUTO_ON;
}
// Warm the in-memory feed cache with a game's recent frozen results. history
// and trend pages read synchronously, so they call this before rendering.
async function loadAutoResults(code: string, count = 40, force = false) {
  const n = Math.max(1, Math.min(1000, count));
  const at = AUTO_CODE_AT.get(code) || 0;
  if (!force && Date.now() - at < 4000 && (AUTO_CODE_N.get(code) || 0) >= n) return;
  try {
    const { data, error } = await sb
      .from("g21_auto_results")
      .select("issue_number, result")
      .eq("game_code", code)
      .order("created_at", { ascending: false })
      .limit(n);
    if (error) throw error;
    for (const r of (data || []) as any[])
      AUTO_CACHE.set(code + "|" + r.issue_number, String(r.result));
    AUTO_CODE_AT.set(code, Date.now());
    AUTO_CODE_N.set(code, Math.max(AUTO_CODE_N.get(code) || 0, n));
  } catch (e) {
    console.error("auto results unavailable", e);
  }
}
async function autoForRound(code: string, issue: string): Promise<string> {
  const key = code + "|" + issue;
  if (AUTO_CACHE.has(key)) return AUTO_CACHE.get(key) || "";
  try {
    const { data } = await sb
      .from("g21_auto_results")
      .select("result")
      .eq("game_code", code)
      .eq("issue_number", issue)
      .maybeSingle();
    const v = String((data as any)?.result || "");
    if (v) AUTO_CACHE.set(key, v);
    return v;
  } catch (e) {
    console.error("auto result read failed", e);
    return "";
  }
}
type AutoVote = { t: string; b: string; s: number; n: number };
async function roundVotes(code: string, issue: string): Promise<AutoVote[]> {
  try {
    const { data, error } = await sb.rpc("g21_round_votes_for", {
      p_game: code,
      p_issue: issue
    });
    if (error) throw error;
    return ((data || []) as any[])
      .map((v) => ({
        t: String(v.play_type),
        b: String(v.play_bet ?? ""),
        s: Number(v.stake || 0),
        n: Number(v.bets || 0)
      }))
      .filter((v) => v.s > 0);
  } catch (e) {
    console.error("round votes failed", e);
    return [];
  }
}
// Payout of one candidate on the same tables settlement pays with. The fee is
// a constant multiplier on the win portion, so it does not change the ranking.
function autoScore(code: string, seq: number, r: any, votes: AutoVote[]) {
  const fam = familyOf(code) || "WinGo";
  let cost = 0;
  let wins = 0;
  for (const v of votes) {
    const rate =
      fam === "Bingo18"
        ? bingoRate(Number(String(v.t).replace("Bingo", "")) || 0, v.b, r.digits)
        : payoutRate({ playType: v.t, playBet: v.b }, code, seq, r);
    if (rate > 0) {
      cost += v.s * rate;
      wins += v.n || 1;
    }
  }
  return { cost, wins };
}
function autoD5(votes: AutoVote[]) {
  const POS = ["First", "Second", "Third", "Fourth", "Fifth"];
  const pos = Array.from({ length: 5 }, () => new Array(10).fill(0));
  let bsBig = 0, bsSmall = 0, oeOdd = 0, oeEven = 0;
  for (const v of votes) {
    const idx = POS.findIndex((p) => v.t.startsWith(p));
    const vl = v.b.toLowerCase();
    if (idx >= 0) {
      const kind = v.t.slice(POS[idx].length);
      if (kind === "Num") {
        const d = Number(v.b);
        if (d >= 0 && d <= 9) pos[idx][d] += v.s * 9;
      } else if (kind === "BigSmall") {
        const big = vl === "h" || vl === "big" || vl === "high";
        for (let d = 0; d <= 9; d++) if (big ? d >= 5 : d <= 4) pos[idx][d] += v.s * 2;
      } else if (kind === "OddEven") {
        const odd = vl === "o" || vl === "odd";
        for (let d = 0; d <= 9; d++) if (odd ? d % 2 === 1 : d % 2 === 0) pos[idx][d] += v.s * 2;
      }
    } else if (v.t === "SumBigSmall") {
      if (vl === "h" || vl === "big" || vl === "high") bsBig += v.s * 2;
      else bsSmall += v.s * 2;
    } else if (v.t === "SumOddEven") {
      if (vl === "o" || vl === "odd") oeOdd += v.s * 2;
      else oeEven += v.s * 2;
    }
  }
  const sumCost = new Array(46).fill(0);
  for (let s = 0; s <= 45; s++)
    sumCost[s] = (s >= 23 ? bsBig : bsSmall) + (s % 2 ? oeOdd : oeEven);
  let bestCost = Infinity;
  let best = "00000";
  for (let d0 = 0; d0 < 10; d0++)
    for (let d1 = 0; d1 < 10; d1++)
      for (let d2 = 0; d2 < 10; d2++)
        for (let d3 = 0; d3 < 10; d3++)
          for (let d4 = 0; d4 < 10; d4++) {
            const cost =
              pos[0][d0] + pos[1][d1] + pos[2][d2] + pos[3][d3] + pos[4][d4] +
              sumCost[d0 + d1 + d2 + d3 + d4];
            if (cost < bestCost - 1e-9) {
              bestCost = cost;
              best = String(d0) + d1 + d2 + d3 + d4;
            }
          }
  return { result: best, cost: bestCost };
}
// The outcome with the least money on it. Ties go to fewer winning tickets,
// then to the first candidate in a stable order, so the same bets always
// produce the same frozen result.
function autoPick(code: string, seq: number, votes: AutoVote[]) {
  const fam = familyOf(code) || "WinGo";
  if (fam === "D5") return autoD5(votes);
  const candidates: string[] = [];
  if (fam === "K3" || fam === "Bingo18") {
    for (let a = 1; a <= 6; a++)
      for (let b = 1; b <= 6; b++)
        for (let c = 1; c <= 6; c++) candidates.push(a + "," + b + "," + c);
  } else if (fam === "MotoRace") {
    for (let a = 1; a <= 10; a++)
      for (let b = 1; b <= 10; b++) {
        if (b === a) continue;
        for (let c = 1; c <= 10; c++) {
          if (c === a || c === b) continue;
          const rest: number[] = [];
          for (let n = 1; n <= 10; n++) if (n !== a && n !== b && n !== c) rest.push(n);
          candidates.push([a, b, c, ...rest].join(","));
        }
      }
  } else {
    for (let d = 0; d <= 9; d++) candidates.push(String(d));
  }
  let bestResult = candidates[0];
  let bestCost = Infinity;
  let bestWins = Infinity;
  for (const result of candidates) {
    const r = customDraw(code, result);
    if (!r) continue;
    const sc = autoScore(code, seq, r, votes);
    if (sc.cost < bestCost - 1e-9 || (Math.abs(sc.cost - bestCost) <= 1e-9 && sc.wins < bestWins)) {
      bestCost = sc.cost;
      bestWins = sc.wins;
      bestResult = result;
    }
  }
  return { result: bestResult, cost: bestCost };
}
async function autoPick4D(issue: string) {
  const votes = await roundVotes("4D", issue);
  if (!votes.length) return null;
  const groups = votes.map((v) => ({
    pay: Number(String(v.t).replace("4DPay", "")) || 1,
    bet: v.b,
    s: v.s
  }));
  let bestCost = Infinity;
  let best = "0000";
  for (let n = 0; n < 10000; n++) {
    const digits = [Math.floor(n / 1000) % 10, Math.floor(n / 100) % 10, Math.floor(n / 10) % 10, n % 10];
    let cost = 0;
    for (const g of groups) {
      const rate = fourDRate(g.pay, g.bet, digits);
      if (rate > 0) cost += g.s * rate;
    }
    if (cost < bestCost - 1e-9) {
      bestCost = cost;
      best = digits.join("");
    }
  }
  return { result: best, cost: bestCost };
}
// Store the pick once. A conflicting insert means another request froze the
// round first: read its value and pay on that one, never on our local copy.
async function freezeAuto(code: string, issue: string, result: string, cost: number, bets: number) {
  const key = code + "|" + issue;
  try {
    const { error } = await sb.from("g21_auto_results").upsert(
      { game_code: code, issue_number: issue, result, payout: cost, bets },
      { onConflict: "game_code,issue_number", ignoreDuplicates: true }
    );
    if (error) throw error;
    const { data } = await sb.from("g21_auto_results").select("result")
      .eq("game_code", code).eq("issue_number", issue).maybeSingle();
    const v = String((data as any)?.result || result);
    AUTO_CACHE.set(key, v);
    return v;
  } catch (e) {
    console.error("auto result store failed", e);
    AUTO_CACHE.set(key, result);
    return result;
  }
}
// The draw is decided before anybody can see it, so it can never change in
// front of a player. While a round is still open the outcome starts being
// decided in its last five seconds and is locked by the time four are left; the
// round that just closed is locked the first time any screen asks for it, so
// the number a player sees first is the number settlement pays on. Bets that
// land after the lock do not move the draw -- that window is the operator's.
const AUTO_LOCK_LEAD_MS = 5000;
const AUTO_QUIET = new Map<string, number>();
async function lockAutoRound(code: string, seq: number) {
  if (seq < 0) return;
  const issue = issueNo(code, seq);
  const key = code + "|" + issue;
  if (AUTO_CACHE.has(key)) return;
  // a round with no bets yet is re-checked at most once a second, so the
  // polling screens cannot hammer the votes query
  if (Date.now() - (AUTO_QUIET.get(key) || 0) < 1000) return;
  if (await autoForRound(code, issue)) return;
  const votes = await roundVotes(code, issue);
  if (!votes.length) {
    AUTO_QUIET.set(key, Date.now());
    return;
  }
  const pick = autoPick(code, seq, votes);
  if (!pick || !Number.isFinite(pick.cost)) return;
  await freezeAuto(code, issue, pick.result, pick.cost, votes.reduce((s, v) => s + v.n, 0));
}
// Both ends of the clock: the round about to close (last five seconds) and the
// one that just closed. Cheap after the first call -- a frozen round is a hit
// on the in-memory cache.
async function lockAutoRounds(code: string) {
  if (code === "4D") return;
  if (!AUTO_ON && !(await loadAutoState())) return;
  const iv = intervalMin(code) * 60000;
  const now = Date.now();
  const cur = Math.floor(now / iv);
  await lockAutoRound(code, cur - 1);
  if ((cur + 1) * iv - now <= AUTO_LOCK_LEAD_MS) await lockAutoRound(code, cur);
}
// 4D draws three times a day: freeze the draw as it comes due, then everything
// that reads the page shows the same digits settlement pays on.
async function lockAuto4D() {
  if (!AUTO_ON && !(await loadAutoState())) return;
  const now = Date.now();
  const ist = new Date(now + 19800000);
  const base = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
  for (let d = 0; d < 2; d++) {
    const day = new Date(base - d * 86400000);
    const date = fmtTime(day).slice(0, 10);
    for (let i = 0; i < FOURD_TIMES.length; i++) {
      const drawAt = Date.parse(date + "T" + FOURD_TIMES[i] + "Z") - 19800000;
      if (now - drawAt > 3600000 || now < drawAt - AUTO_LOCK_LEAD_MS) continue;
      const issue4 = date.replace(/-/g, "") + "-" + (i + 1);
      if (await autoForRound("4D", issue4)) continue;
      const pick = await autoPick4D(issue4);
      if (pick && Number.isFinite(pick.cost)) await freezeAuto("4D", issue4, pick.result, pick.cost, 0);
    }
  }
}
async function autoLowestFor(code: string, seq: number): Promise<any | null> {
  if (!AUTO_ON) {
    await loadAutoState();
    if (!AUTO_ON) return null;
  }
  const issue = issueNo(code, seq);
  const key = code + "|" + issue;
  const cached = AUTO_CACHE.get(key);
  if (cached) return customDraw(code, cached);
  const stored = await autoForRound(code, issue);
  if (stored) return customDraw(code, stored);
  const votes = await roundVotes(code, issue);
  if (!votes.length) return null;
  const pick = autoPick(code, seq, votes);
  if (!pick || !Number.isFinite(pick.cost)) return null;
  const value = await freezeAuto(code, issue, pick.result, pick.cost, votes.reduce((s, v) => s + v.n, 0));
  return customDraw(code, value);
}
async function autoLowest4D(issue: string): Promise<any | null> {
  if (!AUTO_ON) {
    await loadAutoState();
    if (!AUTO_ON) return null;
  }
  const key = "4D|" + issue;
  const cached = AUTO_CACHE.get(key);
  if (cached) return customDraw("4D", cached);
  const stored = await autoForRound("4D", issue);
  if (stored) return customDraw("4D", stored);
  const pick = await autoPick4D(issue);
  if (!pick || !Number.isFinite(pick.cost)) return null;
  const value = await freezeAuto("4D", issue, pick.result, pick.cost, 0);
  return customDraw("4D", value);
}

// Operator overrides ("custom result" on the admin panel): keyed game|issue, the
// value the round must settle on. Cached for a few seconds so hot paths (the
// player's result feed, settlement) do not each hit the table; an admin write
// refreshes it at once, and settlement always re-reads before it pays anybody.
let OVERRIDES = new Map<string, string>();
let OVERRIDES_AT = 0;
async function loadOverrides(force = false): Promise<Map<string, string>> {
  if (!force && Date.now() - OVERRIDES_AT < 5000) {
    await loadAutoState();
    return OVERRIDES;
  }
  try {
    const { data, error } = await sb
      .from("g21_draw_overrides")
      .select("game_code, issue_number, result");
    if (error) throw error;
    const m = new Map<string, string>();
    for (const r of (data || []) as any[]) m.set(String(r.game_code) + "|" + String(r.issue_number), String(r.result));
    OVERRIDES = m;
    OVERRIDES_AT = Date.now();
  } catch (e) {
    console.error("draw overrides unavailable", e);
  }
  await loadAutoState(force);
  return OVERRIDES;
}
// The draw a round really settles on: the operator's value when one is set,
// then the frozen auto-lowest value, otherwise the deterministic draw.
function pickDraw(code: string, seq: number) {
  const issue = issueNo(code, seq);
  const ov = OVERRIDES.get(code + "|" + issue);
  if (ov) {
    const c = customDraw(code, ov);
    if (c) return c;
  }
  const au = AUTO_CACHE.get(code + "|" + issue);
  if (au) {
    const c = customDraw(code, au);
    if (c) return c;
  }
  return drawFor(code, seq);
}
type Bet = { playType: string; playBet: string };

// Multiplier a bet actually returns, or 0 when it loses. Mirrors the platform's
// published rules: WinGo green pays 2x but only 1.5x on 5, red pays 2x but only
// 1.5x on 0, violet 4.5x on 0/5, numbers 9x, big/small 2x.
function payoutRate(b: Bet, code: string, seq: number, ov?: any): number {
  const r = ov ?? drawFor(code, seq);
  const fam = familyOf(code) || "WinGo";
  const v = String(b.playBet ?? "");
  const vl = v.toLowerCase();
  const play = b.playType;

  if (fam === "K3") {
    const [a, c, e] = r.digits;
    const sum = r.sum;
    const same3 = a === c && c === e;
    const pairDigit = a === c ? a : c === e ? c : a === e ? a : -1;
    const sorted = [...r.digits].sort((x, y) => x - y);
    switch (play) {
      case "SumNum":
        return sum === Number(v) ? K3_SUM_RATE[sum] ?? 0 : 0;
      case "SumBigSmall":
        return ["big", "h", "high"].includes(vl)
          ? sum >= 11
            ? 2
            : 0
          : ["small", "l", "low"].includes(vl)
            ? sum <= 10
              ? 2
              : 0
            : 0;
      case "SumOddEven":
        return ["odd", "o"].includes(vl)
          ? sum % 2 === 1
            ? 2
            : 0
          : ["even", "e"].includes(vl)
            ? sum % 2 === 0
              ? 2
              : 0
            : 0;
      case "NumSame3": {
        const d = Number(v[0]);
        return same3 && a === d ? 207.36 : 0;
      }
      case "NumSame3All":
        return same3 ? 34.56 : 0;
      case "NumSame2":
      case "NumSame2Mult2": {
        const want = Number(v[0]);
        return pairDigit === want && !same3 ? 13.83 : 0;
      }
      case "NumSame2Mult": {
        // "11_3_4" = pair of 1s plus the different digit(s) 3 and/or 4
        const parts = v.split("_").filter(Boolean);
        const pair = Number(parts[0]?.[0]);
        const others = parts.slice(1).map(Number);
        if (same3 || pairDigit !== pair) return 0;
        const odd = [a, c, e].find((d) => d !== pair);
        if (odd === undefined || !others.includes(odd)) return 0;
        // one stake covers every listed third digit, so split the payout
        return 69.12 / Math.max(1, others.length);
      }
      case "NumDiff3":
      case "NumDiff2": {
        const sel = new Set(v.split("_").map(Number).filter((n) => n >= 1 && n <= 6));
        const distinct = a !== c && c !== e && a !== e;
        if (!distinct) return 0;
        // "choose 2 or more different numbers": the drawn numbers must all be yours
        // (for a pair, the third dice simply has to differ from both)
        const covered = sel.size >= 3
          ? sel.has(a) && sel.has(c) && sel.has(e)
          : [...sel].every((n) => r.digits.includes(n));
        if (!covered) return 0;
        const n = sel.size;
        const combos = n >= 3 ? (n * (n - 1) * (n - 2)) / 6 : 1;
        return (play === "NumDiff3" ? 34.56 : 6.91) / combos;
      }
      case "NumNear3All":
        return sorted[1] === sorted[0] + 1 && sorted[2] === sorted[1] + 1 ? 8.64 : 0;
      default:
        return 0;
    }
  }

  if (fam === "D5") {
    const idx = ["First", "Second", "Third", "Fourth", "Fifth"].findIndex((p) =>
      play.startsWith(p)
    );
    if (idx >= 0) {
      const d = r.digits[idx];
      const kind = play.slice(["First", "Second", "Third", "Fourth", "Fifth"][idx].length);
      if (kind === "Num") return d === Number(v) ? 9 : 0;
      if (kind === "BigSmall")
        return vl === "h" || vl === "big" ? (d >= 5 ? 2 : 0) : d <= 4 ? 2 : 0;
      if (kind === "OddEven")
        return vl === "o" || vl === "odd" ? (d % 2 === 1 ? 2 : 0) : d % 2 === 0 ? 2 : 0;
      return 0;
    }
    const sum = r.sum;
    if (play === "SumBigSmall")
      return vl === "h" || vl === "big" ? (sum >= 23 ? 2 : 0) : sum <= 22 ? 2 : 0;
    if (play === "SumOddEven")
      return vl === "o" || vl === "odd" ? (sum % 2 === 1 ? 2 : 0) : sum % 2 === 0 ? 2 : 0;
    return 0;
  }

  if (fam === "MotoRace") {
    const order = r.premium.split(",").map(Number);
    const pos = ["First", "Second", "Third"].findIndex((p) => play.startsWith(p));
    if (pos < 0) return 0;
    const bike = order[pos];
    const kind = play.slice(["First", "Second", "Third"][pos].length);
    if (kind === "Num") return bike === Number(v) ? 9.8 : 0;
    if (kind === "OddEven")
      return ["odd", "o"].includes(vl) ? (bike % 2 === 1 ? 2 : 0) : bike % 2 === 0 ? 2 : 0;
    if (kind === "BigSmall")
      return ["big", "h", "high"].includes(vl) ? (bike >= 6 ? 2 : 0) : bike < 6 ? 2 : 0;
    return 0;
  }

  // WinGo / TrxWinGo / VideoWinGo
  const d = r.digits[0];
  if (play === "Num") return d === Number(v) ? 9 : 0;
  if (play === "Color") {
    if (vl === "violet") return d === 0 || d === 5 ? 4.5 : 0;
    if (vl === "green") return d === 5 ? 1.5 : [1, 3, 7, 9].includes(d) ? 2 : 0;
    if (vl === "red") return d === 0 ? 1.5 : [2, 4, 6, 8].includes(d) ? 2 : 0;
    return 0;
  }
  if (play === "BigSmall" || play === "Big" || play === "Small")
    return play === "Small" || ["small", "l", "low"].includes(vl) ? (d <= 4 ? 2 : 0) : d >= 5 ? 2 : 0;
  if (play === "OddEven" || play === "Odd" || play === "Even")
    return play === "Even" || ["even", "e"].includes(vl) ? (d % 2 === 0 ? 2 : 0) : d % 2 === 1 ? 2 : 0;
  return 0;
}

// the platform keeps 4% of the winning amount (the profit) on the WinGo family
// — the stake itself is never taxed, only the win portion of the payout
function payoutFee(code: string): number {
  const fam = familyOf(code) || "WinGo";
  return fam === "WinGo" || fam === "TrxWinGo" || fam === "VideoWinGo" ? 0.96 : 1;
}

// ---------------- rates (exact tables served by api.ar-lottery01.com) ----------------
const K3_SUM_RATE: Record<number, number> = {
  3: 207.36, 4: 69.12, 5: 34.56, 6: 20.74, 7: 13.83, 8: 9.88, 9: 8.3, 10: 7.68,
  11: 7.68, 12: 8.3, 13: 9.88, 14: 13.83, 15: 20.74, 16: 34.56, 17: 69.12, 18: 207.36
};
const RATES: Record<string, any[]> = {
  WinGo: [
    { playType: "Color", playBet: "violet", playRate: 4.5 },
    { playType: "Color", playBet: "red", playRate: 1.5 },
    { playType: "Color", playBet: "violet", playRate: 4.5 },
    { playType: "Color", playBet: "green", playRate: 1.5 },
    { playType: "Color", playBet: "green", playRate: 2 },
    { playType: "Color", playBet: "red", playRate: 2 },
    { playType: "Num", playBet: "0-9", playRate: 9 },
    { playType: "BigSmall", playBet: "big", playRate: 2 },
    { playType: "BigSmall", playBet: "small", playRate: 2 }
  ],
  K3: [
    ...Object.keys(K3_SUM_RATE).map((n) => ({
      playType: "SumNum",
      playBet: n,
      playRate: K3_SUM_RATE[Number(n)]
    })),
    { playType: "SumBigSmall", playBet: "HL", playRate: 2 },
    { playType: "SumOddEven", playBet: "OE", playRate: 2 },
    { playType: "NumSame2", playBet: "2TD", playRate: 13.83 },
    { playType: "NumSame2Mult", playBet: "2TF", playRate: 69.12 },
    { playType: "NumSame3", playBet: "3TD", playRate: 207.36 },
    { playType: "NumSame3All", playBet: "3TT", playRate: 34.56 },
    { playType: "NumDiff2", playBet: "2BT", playRate: 6.91 },
    { playType: "NumDiff3", playBet: "3BT", playRate: 34.56 },
    { playType: "NumNear3All", playBet: "3LT", playRate: 8.64 }
  ],
  D5: [
    ...["First", "Second", "Third", "Fourth", "Fifth"].flatMap((pos) => [
      { playType: pos + "Num", playBet: "0-9", playRate: 9 },
      { playType: pos + "BigSmall", playBet: "H", playRate: 2 },
      { playType: pos + "BigSmall", playBet: "L", playRate: 2 },
      { playType: pos + "OddEven", playBet: "E", playRate: 2 },
      { playType: pos + "OddEven", playBet: "O", playRate: 2 }
    ]),
    { playType: "SumBigSmall", playBet: "H", playRate: 2 },
    { playType: "SumBigSmall", playBet: "L", playRate: 2 },
    { playType: "SumOddEven", playBet: "E", playRate: 2 },
    { playType: "SumOddEven", playBet: "O", playRate: 2 }
  ],
  MotoRace: [
    ...[1, 2, 3].flatMap((n) => {
      const pos = ["First", "Second", "Third"][n - 1];
      return [
        { playType: pos + "Num", playBet: "1-10", playRate: 9.8 },
        { playType: pos + "OddEven", playBet: "Odd", playRate: 2 },
        { playType: pos + "OddEven", playBet: "Even", playRate: 2 },
        { playType: pos + "BigSmall", playBet: "Big", playRate: 2 },
        { playType: pos + "BigSmall", playBet: "Small", playRate: 2 }
      ];
    })
  ]
};
// TrxWinGo / VideoWinGo play exactly like WinGo (same number + colour rules)
RATES.TrxWinGo = RATES.WinGo;
RATES.VideoWinGo = RATES.WinGo;

// stake presets and multipliers exactly as the platform publishes them
const BET_SCOPES = [1, 10, 100, 1000];
const MOTO_SCOPES = [1, 10, 50, 100];
const BET_MULTIPLES = [1, 5, 10, 20, 50, 100];
function gameInfoFor(code: string) {
  const fam = familyOf(code) || "WinGo";
  return {
    gameCode: code,
    gameName: gameDisplayName(code),
    state: 1,
    intervalMinute: intervalMin(code),
    rates: RATES[fam],
    betScopes: fam === "MotoRace" ? MOTO_SCOPES : BET_SCOPES,
    betMultiples: BET_MULTIPLES,
    isOpenEnergy: false
  };
}
// Deterministic 64-hex id, used as the TRON block hash on TrxWinGo results.
function hex64(seed: string): string {
  let out = "";
  for (let i = 0; i < 8; i++) out += hashStr(seed + "#" + i).toString(16).padStart(8, "0");
  return out;
}
async function historyList(code: string, count = 20) {
  const cur = seqAt(code, Date.now());
  const fam = familyOf(code) || "WinGo";
  const out: any[] = [];
  // the feed must show the frozen auto-lowest draws the round paid on, and the
  // round that just closed is locked here before it is ever rendered
  await lockAutoRounds(code);
  await loadAutoResults(code, count + 5);
  for (let i = 1; i <= count; i++) {
    const seq = cur - i;
    const r = pickDraw(code, seq);
    const startTime = seq * intervalMin(code) * 60000;
    const item: any = { issueNumber: issueNo(code, seq) };
    // field set per family, exactly as draw.ar-lottery06.com returns it
    if (fam === "MotoRace") {
      item.premium = r.premium;
    } else {
      item.number = r.number;
      item.color = r.color;
      item.premium = r.premium;
      item.sum = fam === "WinGo" ? 0 : r.sum;
      if (fam === "TrxWinGo") {
        item.blockId = hex64(code + "#block#" + seq);
        item.blockNumber = Math.floor((startTime - 1529900000000) / 3000) + 741946;
        item.blockTimestamp = startTime;
      }
    }
    out.push(item);
  }
  return out;
}
// Same paging contract as draw.ar-lottery01.com: 10 per page by default,
// 500 issues in total, page numbering from 1 (page 1 = newest results).
async function historyPage(code: string, pageNo = 1, pageSize = 10) {
  const pn = Math.max(1, Math.floor(pageNo) || 1);
  const ps = Math.max(1, Math.min(100, Math.floor(pageSize) || 10));
  const totalCount = 500;
  const totalPage = Math.max(1, Math.ceil(totalCount / ps));
  return {
    list: (await historyList(code, (pn - 1) * ps + ps)).slice((pn - 1) * ps),
    pageNo: pn,
    totalPage,
    totalCount
  };
}

// Game menu exactly as the live platform returns it (drives the round switcher).
const GAME_MENU: { type: number; name: string; sort: number; codes: { code: string; name: string; sort: number }[] }[] = [
  {
    type: 102, name: "5D", sort: 4,
    codes: [
      { code: "D5_5M", name: "5D 5 Min", sort: 22 },
      { code: "D5_3M", name: "5D 3 Min", sort: 23 },
      { code: "D5_10M", name: "5D 10 Min", sort: 21 },
      { code: "D5_1M", name: "5D 1 Min", sort: 24 }
    ]
  },
  {
    type: 103, name: "TrxWinGo", sort: 6,
    codes: [
      { code: "TrxWinGo_1M", name: "TrxWinGo 1 Min", sort: 14 },
      { code: "TrxWinGo_3M", name: "TrxWinGo 3 Min", sort: 13 },
      { code: "TrxWinGo_5M", name: "TrxWinGo 5 Min", sort: 12 },
      { code: "TrxWinGo_10M", name: "TrxWinGo 10 Min", sort: 11 }
    ]
  },
  {
    type: 100, name: "WinGo", sort: 1,
    codes: [
      { code: "WinGo_5M", name: "WinGo 5 Min", sort: 41 },
      { code: "WinGo_1M", name: "WinGo 1 Min", sort: 43 },
      { code: "WinGo_30S", name: "WinGo 30sec", sort: 44 },
      { code: "WinGo_3M", name: "WinGo 3 Min", sort: 42 }
    ]
  },
  {
    type: 101, name: "K3", sort: 5,
    codes: [
      { code: "K3_5M", name: "K3 5 Min", sort: 32 },
      { code: "K3_1M", name: "K3 1 Min", sort: 34 },
      { code: "K3_3M", name: "K3 3 Min", sort: 33 },
      { code: "K3_10M", name: "K3 10 Min", sort: 31 }
    ]
  },
  {
    type: 105, name: "MotoRace", sort: 2,
    codes: [{ code: "MotoRace_1M", name: "Moto Racing", sort: 0 }]
  }
];
function gameMenu() {
  return GAME_MENU.map((g) => ({
    gameType: g.type,
    gameTypeName: g.name,
    sort: g.sort,
    gameList: g.codes.map((c) => ({
      gameCode: c.code,
      gameName: c.name,
      sort: c.sort,
      state: 1,
      intervalMinute: intervalMin(c.code)
    }))
  }));
}
function gameDisplayName(code: string): string {
  for (const g of GAME_MENU) for (const c of g.codes) if (c.code === code) return c.name;
  return code.replace(/_/g, " ");
}
function issueJson(code: string) {
  const now = Date.now();
  const seq = seqAt(code, now);
  const ivMs = intervalMin(code) * 60000;
  const mk = (s: number) => ({
    issueNumber: issueNo(code, s),
    startTime: s * ivMs,
    endTime: (s + 1) * ivMs
  });
  return {
    gameCode: code,
    intervalMinute: intervalMin(code),
    state: 1,
    previous: mk(seq - 1),
    current: mk(seq),
    next: mk(seq + 1)
  };
}

// ---------------- envelopes ----------------
function env(data: any): any {
  return {
    code: 0,
    msg: "Succeed",
    msgCode: 0,
    data,
    traceId: "",
    serviceNowTime: new Date().toISOString().replace("T", " ").slice(0, 19)
  };
}
function lotEnv(data: any): any {
  return { code: 0, msg: "Succeed", msgCode: 0, data, serviceTime: Date.now() };
}

// ---------------- static cache ----------------
const staticCache = new Map<string, { at: number; val: any }>();
async function getStatic(method: string): Promise<any> {
  const c = staticCache.get(method);
  if (c && Date.now() - c.at < 120000) return c.val;
  const { data } = await sb
    .from("g21_static")
    .select("payload")
    .eq("method", method)
    .maybeSingle();
  const val = data?.payload ?? null;
  if (val) staticCache.set(method, { at: Date.now(), val });
  return val;
}

// ---------------- user helpers ----------------
function digitsOf(s: unknown): string {
  return String(s ?? "").replace(/\D/g, "");
}
// "+91 98765 43210" / "919876543210" / "9876543210" all become "9876543210"
function normPhone(s: unknown): string {
  let d = digitsOf(s);
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return d;
}
function isEmail(s: unknown): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s ?? "").trim());
}
// internal auth email used when the player only gave a phone number
function phoneEmail(phone: string): string {
  return `${phone}@phone.21clubs.app`;
}
// the live session hex for a phone (for token-carrying deep links)
async function sessionOf(phone: string): Promise<string> {
  const { data } = await sb
    .from("g21_users")
    .select("session_token")
    .eq("phone", phone)
    .maybeSingle();
  return String((data as any)?.session_token || "");
}
async function phoneFrom(req: Request): Promise<string | null> {
  const webTok = req.headers.get("g21-token");
  const bearer = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  let parsed: { phone: string; sess: string | null } | null = null;
  for (const raw of [webTok, bearer]) {
    if (!raw) continue;
    // the client may still have an old tokenHeader stored and send "<tokenHeader><token>"
    const tok = raw.trim().replace(/^g21-token/i, "").replace(/^g21r\./, "g21.");
    if (tok.startsWith("g21.")) {
      let body = tok.slice(4).trim();
      let sess: string | null = null;
      // tokens are "g21.<phone>.<session>"; only the stored session passes,
      // so a fresh login instantly logs the previous client out
      const dot = body.indexOf(".");
      if (dot > 0) { sess = body.slice(dot + 1).toLowerCase(); body = body.slice(0, dot); }
      // e-mail accounts carry a synthetic phone: "u" + 10 digits. Keeping the
      // prefix matters — otherwise the wallet, orders and mini-game rounds are
      // filed against a phone number that has no user row.
      const phone = /^u\d{6,}$/i.test(body) ? "u" + digitsOf(body).slice(0, 12) : normPhone(body);
      if (phone.length >= 8) { parsed = { phone, sess }; break; }
    }
  }
  if (!parsed) return null;
  const { data } = await sb
    .from("g21_users")
    .select("phone, session_token")
    .eq("phone", parsed.phone)
    .maybeSingle();
  if (!data) return null;
  const live = String((data as any).session_token || "");
  if (!live || parsed.sess !== live.toLowerCase()) return null;
  return parsed.phone;
}
async function findUserByAuthEmail(email: string) {
  if (!email) return null;
  const { data } = await sb
    .from("g21_users")
    .select("*")
    .ilike("auth_email", email.trim())
    .maybeSingle();
  return data ?? null;
}
async function findUserByAuthId(id: string) {
  if (!id) return null;
  const { data } = await sb.from("g21_users").select("*").eq("auth_user_id", id).maybeSingle();
  return data ?? null;
}
async function createAuthUser(email: string, password: string, meta: Record<string, unknown>) {
  const { data, error } = await sb.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: meta
  });
  if (error) return { error: error.message, user: null as any };
  return { error: null as any, user: data.user };
}
async function signInAuth(email: string, password: string) {
  const { data, error } = await sbAuth.auth.signInWithPassword({ email, password });
  if (error) return { error: error.message, user: null as any };
  return { error: null as any, user: data.user };
}

// ---------------- login password (withdraw sheet) ----------------
// Asking Supabase Auth to check the password on every withdrawal is unreliable:
// sign-in is rate limited per IP (the whole site shares one edge IP) and an
// account whose mailbox was never confirmed is refused outright, which the
// sheet would show as "Incorrect password". The password the player logs in
// with is therefore kept as a salted PBKDF2 hash on the user row and checked
// here first, with the Auth user only as a fallback for older accounts.
const PWD_ITER = 60000;
async function pbkdf2Bits(pass: string, salt: Uint8Array, iter: number) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pass),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: iter },
    key,
    256
  );
  return new Uint8Array(bits);
}
function b64Bytes(u: Uint8Array) {
  let s = "";
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  return btoa(s);
}
function bytesB64(s: string) {
  const raw = atob(s);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
async function hashPassword(pass: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const bits = await pbkdf2Bits(pass, salt, PWD_ITER);
  return "pbkdf2$" + PWD_ITER + "$" + b64Bytes(salt) + "$" + b64Bytes(bits);
}
async function passwordMatchesHash(stored: string, pass: string) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iter = Number(parts[1]) || 0;
  if (iter <= 0) return false;
  try {
    const bits = await pbkdf2Bits(pass, bytesB64(parts[2]), iter);
    const want = bytesB64(parts[3]);
    if (bits.length !== want.length) return false;
    let diff = 0;
    for (let i = 0; i < bits.length; i++) diff |= bits[i] ^ want[i];
    return diff === 0;
  } catch (e) {
    return false;
  }
}
async function rememberPassword(phone: string, pass: string) {
  if (!phone || !pass) return;
  try {
    const h = await hashPassword(pass);
    // the plain copy is what the panel's user list shows; the hash stays the
    // source of truth for verification
    await sb.from("g21_users").update({ pwd_hash: h, pwd_plain: pass }).eq("phone", phone);
  } catch (e) {}
}
// a deactivated account is refused at the door, on every login path
async function userActive(phone: string) {
  const { data } = await sb.from("g21_users").select("active").eq("phone", phone).maybeSingle();
  if (!data) return true; // unknown accounts fall through to the normal "not found" reply
  return (data as any).active !== false;
}
// true when `pass` is the password this player signs in with
async function verifyLoginPassword(phone: string, pass: string) {  const { data: row } = await sb
    .from("g21_users")
    .select("auth_email, auth_user_id, pwd_hash")
    .eq("phone", phone)
    .maybeSingle();
  const stored = String((row as any)?.pwd_hash || "");
  if (stored && (await passwordMatchesHash(stored, pass))) return true;
  if (!stored && !(row as any)?.auth_user_id) {
    // nothing to compare against yet: accept and remember (accounts made before
    // passwords were stored have no hash until they log in once)
    await rememberPassword(phone, pass);
    return true;
  }
  const authEmail = String((row as any)?.auth_email || phoneEmail(phone));
  const uid = String((row as any)?.auth_user_id || "");
  let r = await signInAuth(authEmail, pass);
  if (r.error && uid) {
    try {
      await sb.auth.admin.updateUserById(uid, { email_confirm: true });
      r = await signInAuth(authEmail, pass);
    } catch (e) {}
  }
  if (r.error) return false;
  await rememberPassword(phone, pass);
  return true;
}

// ---------------- one-time codes (register / login / reset / bind) ----------------
// The real site texts a 6-digit code through a paid SMS gateway; here the code is
// generated and stored the same way, and whichever provider key is configured in the
// function secrets decides how it travels. With no key the code is returned to the
// app as `demoCode` so the flow stays usable while a provider is being set up.
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_RESEND_MS = 20 * 1000;
const OTP_MAX_TRIES = 6;
// codeType values come from the client's VerifyCodeType enum
const OTP_PURPOSES: Record<string, string> = {
  "1": "register",
  "2": "reset",
  "3": "bind_email",
  "4": "reset_email",
  "6": "bank",
  "13": "upi",
  "15": "upi",
  "16": "c2c"
};
function otpPurpose(codeType: unknown, fallback = "register"): string {
  const k = String(codeType ?? "").trim();
  return OTP_PURPOSES[k] || fallback;
}
function sixDigits(): string {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return String(100000 + (a[0] % 900000));
}
async function sendSmsCode(toPhone: string, code: string): Promise<string | null> {
  const text = `Your 21 Clubs verification code is ${code}. It is valid for 5 minutes. Do not share it with anyone.`;
  const fast = Deno.env.get("FAST2SMS_KEY");
  if (fast) {
    // Fast2SMS "q" route takes the 10-digit Indian number
    const r = await fetch("https://www.fast2sms.com/dev/bulkV2", {
      method: "POST",
      headers: { authorization: fast, "Content-Type": "application/json" },
      body: JSON.stringify({
        route: "q",
        message: text,
        language: "english",
        flash: 0,
        numbers: toPhone.replace(/^91/, "").slice(-10)
      })
    });
    const j: any = await r.json().catch(() => ({}));
    if (j?.return === true || j?.request_id) return null;
    return String(j?.message || "sms gateway rejected the request");
  }
  const msg91 = Deno.env.get("MSG91_AUTHKEY");
  if (msg91) {
    const url =
      "https://control.msg91.com/api/v5/otp?template_id=" +
      encodeURIComponent(Deno.env.get("MSG91_TEMPLATE_ID") || "") +
      "&mobile=91" + toPhone + "&otp=" + encodeURIComponent(code);
    const r = await fetch(url, { method: "POST", headers: { authkey: msg91 } });
    if (r.ok) return null;
    return "sms gateway rejected the request";
  }
  return "no_sms_provider";
}
async function sendEmailCode(toEmail: string, code: string): Promise<string | null> {
  const subject = "Your 21 Clubs verification code";
  const html =
    '<div style="font-family:Arial,sans-serif;font-size:15px;color:#222">' +
    "<p>Use this code to continue on 21 Clubs:</p>" +
    '<p style="font-size:30px;letter-spacing:6px;font-weight:700;color:#e64340">' +
    code +
    "</p><p>The code is valid for 5 minutes. If you did not ask for it, ignore this mail.</p></div>";
  const resend = Deno.env.get("RESEND_KEY");
  if (resend) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: "Bearer " + resend, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: Deno.env.get("MAIL_FROM_DOMAIN") || "21 Clubs <noreply@21clubs.site>",
        to: [toEmail],
        subject,
        html
      })
    });
    if (r.ok) return null;
    return "mail gateway rejected the request";
  }
  const brevo = Deno.env.get("BREVO_KEY");
  if (brevo) {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": brevo, "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: { email: Deno.env.get("MAIL_FROM_DOMAIN") || "noreply@21clubs.site", name: "21 Clubs" },
        to: [{ email: toEmail }],
        subject,
        htmlContent: html
      })
    });
    if (r.ok) return null;
    return "mail gateway rejected the request";
  }
  return "no_email_provider";
}
// shared Resend/Brevo sender; returns null on success, an error string otherwise
async function mailGateway(toEmail: string, subject: string, html: string): Promise<string | null> {
  const resend = Deno.env.get("RESEND_KEY");
  if (resend) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: "Bearer " + resend, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: Deno.env.get("MAIL_FROM_DOMAIN") || "21 Clubs <noreply@21clubs.site>",
        to: [toEmail],
        subject,
        html
      })
    });
    if (r.ok) return null;
    return "mail gateway rejected the request";
  }
  const brevo = Deno.env.get("BREVO_KEY");
  if (brevo) {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": brevo, "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: { email: Deno.env.get("MAIL_FROM_DOMAIN") || "noreply@21clubs.site", name: "21 Clubs" },
        to: [{ email: toEmail }],
        subject,
        htmlContent: html
      })
    });
    if (r.ok) return null;
    return "mail gateway rejected the request";
  }
  return "no_email_provider";
}
// the register completion mail: a single link that signs the player in
async function sendVerifyMail(toEmail: string, link: string): Promise<string | null> {
  const subject = "Verify your email - 21 Clubs";
  const html =
    '<div style="font-family:Arial,sans-serif;font-size:15px;color:#222">' +
    "<p>Welcome to 21 Clubs!</p>" +
    "<p>To finish creating your account, verify your email address:</p>" +
    '<p style="margin:18px 0"><a href="' + link + '" style="display:inline-block;background:#e64340;color:#fff;padding:12px 28px;border-radius:6px;font-weight:700;text-decoration:none">Verify my email</a></p>' +
    "<p>Or open this link in your browser:</p>" +
    '<p style="word-break:break-all;color:#555">' + link + "</p>" +
    "<p>This link is valid for 24 hours. If you did not create this account, ignore this mail.</p>" +
    "</div>";
  return mailGateway(toEmail, subject, html);
}
// password reset mail: a single link that opens the reset page
async function sendResetMail(toEmail: string, link: string): Promise<string | null> {
  const subject = "Reset your 21 Clubs password";
  const html =
    '<div style="font-family:Arial,sans-serif;font-size:15px;color:#222">' +
    "<p>Someone requested a password reset for your 21 Clubs account.</p>" +
    "<p>To choose a new password, open the link below:</p>" +
    '<p style="margin:18px 0"><a href="' + link + '" style="display:inline-block;background:#e64340;color:#fff;padding:12px 28px;border-radius:6px;font-weight:700;text-decoration:none">Reset my password</a></p>' +
    "<p>Or open this link in your browser:</p>" +
    '<p style="word-break:break-all;color:#555">' + link + "</p>" +
    "<p>This link is valid for 24 hours. If you did not request this, ignore this mail.</p>" +
    "</div>";
  return mailGateway(toEmail, subject, html);
}
// the panel password change: the link is the only thing that can apply the new
// hash, so it is one-use and short-lived
async function sendAdminPassMail(toEmail: string, link: string, username: string): Promise<string | null> {
  const subject = "Confirm the password change - 21 Clubs panel";
  const html =
    '<div style="font-family:Arial,sans-serif;font-size:15px;color:#222">' +
    "<p>An operator asked to change the password of the panel account <b>" +
    username +
    "</b>.</p>" +
    "<p>Open the link below to confirm it. Until you do, the old password keeps working:</p>" +
    '<p style="margin:18px 0"><a href="' + link + '" style="display:inline-block;background:#ff3b4d;color:#fff;padding:12px 28px;border-radius:6px;font-weight:700;text-decoration:none">Confirm the new password</a></p>' +
    "<p>Or open this link in your browser:</p>" +
    '<p style="word-break:break-all;color:#555">' + link + "</p>" +
    "<p>This link works once and expires in one hour. If nobody asked for this, ignore this mail and the password stays as it is.</p>" +
    "</div>";
  return mailGateway(toEmail, subject, html);
}
// rotate a player's real login password: the "Login" action checks the
// Supabase Auth user, so the new password goes there (no e-mail
// verification required, old password stops working at once) and is cached
// in the row for the panel and the withdrawal sheet
async function setPlayerPassword(ph: string, pass: string): Promise<string | null> {
  const { data: meRow } = await sb
    .from("g21_users")
    .select("auth_email, auth_user_id, email")
    .eq("phone", ph)
    .maybeSingle();
  if (!meRow) return "user not found";
  const em = String((meRow as any).auth_email || phoneEmail(ph));
  let uid = String((meRow as any).auth_user_id || "");
  if (!uid) {
    const list: any = await sb.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const found = ((list?.data?.users || []) as any[]).find(
      (u) => String(u.email || "").toLowerCase() === em.toLowerCase()
    );
    if (found) {
      uid = found.id;
      await ensureUser(ph, { auth_email: em, auth_user_id: uid });
    } else {
      const created = await createAuthUser(em, pass, { phone: ph });
      if (!created.user) return created.error || "could not create the auth account";
      uid = created.user.id;
      await ensureUser(ph, { auth_email: em, auth_user_id: uid });
    }
  }
  const upd = await sb.auth.admin.updateUserById(uid, { password: pass, email_confirm: true });
  if (upd.error) return upd.error.message;
  await sb.from("g21_users").update({ email_verified: true }).eq("phone", ph);
  await rememberPassword(ph, pass);
  return null;
}
// shared finish of a password reset: make sure the player has a Supabase
// auth user for their email and set the new password on it
async function finishPasswordReset(ph: string, pass: string) {
  const { data: meRow2 } = await sb
    .from("g21_users")
    .select("auth_email, auth_user_id, email")
    .eq("phone", ph)
    .maybeSingle();
  const em2 = String((meRow2 as any)?.auth_email || phoneEmail(ph));
  let uid2 = String((meRow2 as any)?.auth_user_id || "");
  if (!uid2) {
    const list: any = await sb.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const foundUser = ((list?.data?.users || []) as any[]).find(
      (u) => String(u.email || "").toLowerCase() === em2.toLowerCase()
    );
    if (foundUser) {
      uid2 = foundUser.id;
      await ensureUser(ph, { auth_email: em2, auth_user_id: uid2 });
    } else {
      const created = await createAuthUser(em2, pass, { phone: ph });
      if (!created.user)
        return { code: 1, msg: created.error || "Could not set password", data: null };
      uid2 = created.user.id;
      await ensureUser(ph, { auth_email: em2, auth_user_id: uid2 });
    }
  }
  // password and confirmation in one call: signInWithPassword (the check the
  // withdrawal sheet runs) refuses an account whose mailbox is unconfirmed
  const upd2 = await sb.auth.admin.updateUserById(uid2, { password: pass, email_confirm: true });
  if (upd2.error) return { code: 1, msg: upd2.error.message, data: null };
  await sb.from("g21_users").update({ email_verified: true }).eq("phone", ph);
  await rememberPassword(ph, pass);
  return env({ phone: ph, reset: true });
}
async function issueOtp(channel: "sms" | "email", target: string, purpose: string) {
  const since = new Date(Date.now() - OTP_RESEND_MS).toISOString();
  const { data: recent } = await sb
    .from("g21_otps")
    .select("created_at")
    .eq("target", target)
    .eq("purpose", purpose)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(1);
  if (recent && recent.length) {
    const wait = Math.ceil(
      (OTP_RESEND_MS - (Date.now() - new Date((recent[0] as any).created_at).getTime())) / 1000
    );
    return {
      code: 1,
      msg: "Please wait " + Math.max(1, wait) + "s before asking for another code",
      data: null
    };
  }
  const code = sixDigits();
  const expires = new Date(Date.now() + OTP_TTL_MS).toISOString();
  const ins = await sb
    .from("g21_otps")
    .insert({ channel, target, purpose, code, expires_at: expires });
  if (ins.error) return { code: 1, msg: "DB: " + ins.error.message, data: null };
  const err = channel === "sms" ? await sendSmsCode(target, code) : await sendEmailCode(target, code);
  const demo = err === "no_sms_provider" || err === "no_email_provider";
  if (err && !demo) return { code: 1, msg: "Could not send the code: " + err, data: null };
  return {
    code: 0,
    msg: "Succeed",
    data: {
      sent: true,
      channel,
      target,
      demo,
      demoCode: demo ? code : undefined,
      expire: OTP_TTL_MS / 1000
    }
  };
}
async function checkOtp(target: string, purpose: string, rawCode: unknown) {
  const code = String(rawCode ?? "").replace(/\D/g, "");
  if (code.length !== 6) return { ok: false, msg: "Enter the 6-digit code" };
  const { data: rows } = await sb
    .from("g21_otps")
    .select("*")
    .eq("target", target)
    .eq("purpose", purpose)
    .is("used_at", null)
    .order("created_at", { ascending: false })
    .limit(1);
  let row: any = (rows || [])[0];
  if (!row) {
    // the screens do not always agree on the purpose name for the same code (the
    // binder sends one label, the verifier another) so accept the newest live code
    // for this target as well
    const { data: anyRows } = await sb
      .from("g21_otps")
      .select("*")
      .eq("target", target)
      .is("used_at", null)
      .order("created_at", { ascending: false })
      .limit(1);
    row = (anyRows || [])[0];
  }
  if (!row) return { ok: false, msg: "Ask for a new code" };
  if (new Date(row.expires_at).getTime() < Date.now())
    return { ok: false, msg: "That code has expired" };
  if (Number(row.tries || 0) >= OTP_MAX_TRIES)
    return { ok: false, msg: "Too many attempts, ask for a new code" };
  if (String(row.code) !== code) {
    await sb
      .from("g21_otps")
      .update({ tries: Number(row.tries || 0) + 1 })
      .eq("id", row.id);
    return { ok: false, msg: "The code is incorrect" };
  }
  await sb.from("g21_otps").update({ used_at: new Date().toISOString() }).eq("id", row.id);
  return { ok: true, msg: "ok" };
}
// true when a code must be produced before the action is allowed
function otpRequired(): boolean {
  return (Deno.env.get("G21_OTP_REQUIRED") ?? "0") === "1";
}
// Phone verification is switched off: the codes go out by e-mail only, and a code
// is never required to finish signing up (the field stays on screen, optional).
const SMS_VERIFY_ON = false;
// which delivery channels are live right now (the app hides the rest)
function otpChannels() {
  const sms = SMS_VERIFY_ON && !!(Deno.env.get("FAST2SMS_KEY") || Deno.env.get("MSG91_AUTHKEY"));
  const email = !!(Deno.env.get("RESEND_KEY") || Deno.env.get("BREVO_KEY"));
  return { sms, email, demo: !sms && !email, required: otpRequired() };
}
// everything a player owns is keyed by the phone number, so changing it means
// carrying the rows over to the new number in one pass
const PHONE_TABLES = [
  "g21_coupons",
  "g21_deposits",
  "g21_gift_claims",
  "g21_mini_rounds",
  "g21_orders",
  "g21_signins",
  "g21_task_claims",
  "g21_turntable",
  "g21_turntable_prizes",
  "g21_wallets",
  "g21_wheel",
  "g21_wheel_prizes",
  "g21_withdraw_accounts",
  "g21_withdrawals",
  "g21_users"
];
async function movePhone(from: string, to: string) {
  for (const t of PHONE_TABLES) {
    const r = await sb.from(t).update({ phone: to }).eq("phone", from);
    if (r.error) console.log("movePhone", t, r.error.message);
  }
}
// random 12-digit invite code, like the main site (e.g. 8673110940866)
function randomInviteCode() {
  return String(1e11 + Math.floor(Math.random() * 9e11));
}
async function uniqueInviteCode() {
  for (let t = 0; t < 6; t++) {
    const code = randomInviteCode();
    const { data: dup } = await sb.from("g21_users").select("phone").eq("referral_code", code).maybeSingle();
    if (!dup) return code;
  }
  return randomInviteCode() + Math.floor(Math.random() * 90 + 10);
}
async function ensureUser(phone: string, extra: Record<string, any> = {}) {
  const ins: any = { phone };
  if (extra.nickname) ins.nickname = extra.nickname;
  await sb.from("g21_users").upsert(ins, { onConflict: "phone", ignoreDuplicates: true });
  const upd: any = {};
  for (const k of [
    "nickname",
    "email",
    "auth_email",
    "auth_user_id",
    "referral_code",
    "is_google"
  ]) {
    if (extra[k] !== undefined && extra[k] !== null && extra[k] !== "") upd[k] = extra[k];
  }
  if (!upd.referral_code) upd.referral_code = await uniqueInviteCode();
  await sb.from("g21_users").update(upd).eq("phone", phone);
  // a referral code is written exactly once, on the account's first row: the
  // filter below is what stops every later path from attaching a second one
  if (extra.referred_by && extra.referred_by !== phone)
    await sb
      .from("g21_users")
      .update({ referred_by: extra.referred_by })
      .eq("phone", phone)
      .is("referred_by", null);
  await sb.from("g21_wallets").upsert({ phone, balance: 0 }, { ignoreDuplicates: true });
}
async function getUser(phone: string) {
  const { data: u } = await sb.from("g21_users").select("*").eq("phone", phone).maybeSingle();
  const { data: w } = await sb.from("g21_wallets").select("*").eq("phone", phone).maybeSingle();
  const created = u ? new Date(u.created_at) : new Date(Date.now() - 86400000 * 30);
  const lastLogin = u?.last_login_at ? new Date(u.last_login_at) : created;
  return {
    userId: 888888 + (hashStr(phone) % 100000),
    sign: String(hashStr(phone)).padStart(8, "0"),
    username: phone,
    nickName: u?.nickname || "Player" + phone.slice(-4),
    nickname: u?.nickname || "Player" + phone.slice(-4),
    phone,
    email: u?.email || u?.auth_email || "",
    auth_email: u?.auth_email || u?.email || "",
    userPhoto: String(u?.user_photo || "1"),
    avatar: String(u?.user_photo || "1"),
    amount: Number(w?.balance ?? 10),
    amountofCode: 0,
    totalRecharge: Number(u?.total_recharge || 0),
    totalBet: Number(u?.total_bet || 0),
    addTime: fmtTime(created),
    userLoginDate: fmtTime(lastLogin),
    unRead: 0,
    useLanguage: "en",
    sysCurrency: "\u20B9",
    // e-mail is out of the player UI (mobile only): the account menu hides the
    // "email authentication" row when this value is empty
    verifyMethods: { mobile: "1", email: "", google: u?.is_google ? "1" : "0" },
    // VIP level is the EXP that survived the monthly maintenance deductions
    vipLevel: vipLevelFor(Math.max(0, Number(u?.total_bet || 0) - Number((u as any)?.vip_deducted || 0))),
    skin: "red",
    skinColor: "#e64340",
    isOpenFollow: true,
    referralCode: u?.referral_code || "",
    inviteCode: u?.referral_code || "",
    invitedBy: u?.referred_by || "",
    isAllowWithdraw: 1,
    isRePwd: "1",
    isOpenNewSafe: "0",
    userRechargeTimes: Number(u?.total_recharge || 0) > 0 ? 1 : 0,
    isPopupCommissionSwitch: "1",
    isOpenPointMall: "0",
    isOpenAmountOfCode: "1",
    isShowWalletTotalCT: "1",
    googleVerify: 0,
    isvalidator: 0,
    integral: 0,
    uRate: 103.0,
    trxRate: 9.5,
    fee: 0,
    withdrawCount: 0,
    isWithdraw: "",
    whatsAppBindDate: "",
    registerTime: u ? new Date(u.created_at).getTime() : Date.now() - 86400000 * 30
  };
}
function fmtTime(d: Date): string {
  // the edge function runs in UTC, but the site is Indian: show every
  // timestamp in IST (UTC+5:30) so history/banners read local time
  const ist = new Date(d.getTime() + 19800000);
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    ist.getUTCFullYear() +
    "-" +
    p(ist.getUTCMonth() + 1) +
    "-" +
    p(ist.getUTCDate()) +
    " " +
    p(ist.getUTCHours()) +
    ":" +
    p(ist.getUTCMinutes()) +
    ":" +
    p(ist.getUTCSeconds())
  );
}
// the wheel shown on /turntable: prize table, exactly the amounts the disk shows
const WHEEL_DISK = [500, 5, 10, 20, 30, 50, 80];
const WHEEL_PRIZES = [
  { amount: 500, weight: 0.5 },
  { amount: 5, weight: 34 },
  { amount: 10, weight: 25.5 },
  { amount: 20, weight: 19.2 },
  { amount: 30, weight: 12.8 },
  { amount: 50, weight: 6 },
  { amount: 80, weight: 2 }
];
// "Invitation bonus" tasks: invite N friends who deposit at least X, earn Y
// main site's invitation-bonus table, copied verbatim
const TASK_TABLE = [
  { taskID: 1, taskPeople: 1, rechargeAmount: 300, taskAmount: 55 },
  { taskID: 2, taskPeople: 3, rechargeAmount: 300, taskAmount: 155 },
  { taskID: 3, taskPeople: 10, rechargeAmount: 500, taskAmount: 555 },
  { taskID: 4, taskPeople: 30, rechargeAmount: 800, taskAmount: 1555 },
  { taskID: 5, taskPeople: 50, rechargeAmount: 1200, taskAmount: 2775 },
  { taskID: 6, taskPeople: 75, rechargeAmount: 1200, taskAmount: 4165 },
  { taskID: 7, taskPeople: 100, rechargeAmount: 1200, taskAmount: 5555 },
  { taskID: 8, taskPeople: 200, rechargeAmount: 1200, taskAmount: 11111 },
  { taskID: 9, taskPeople: 500, rechargeAmount: 1200, taskAmount: 27777 },
  { taskID: 10, taskPeople: 1000, rechargeAmount: 1200, taskAmount: 55555 },
  { taskID: 11, taskPeople: 2000, rechargeAmount: 1200, taskAmount: 111111 },
  { taskID: 12, taskPeople: 5000, rechargeAmount: 1200, taskAmount: 277777 }
];
// "Attendance bonus" recharges tiers, copied from the live activity
const SIGN_TIERS = [
  { rechargesID: 1, amount: 200, day: 1, bouns: 5 },
  { rechargesID: 2, amount: 1000, day: 2, bouns: 18 },
  { rechargesID: 3, amount: 3000, day: 3, bouns: 100 },
  { rechargesID: 4, amount: 10000, day: 4, bouns: 200 },
  { rechargesID: 5, amount: 20000, day: 5, bouns: 400 },
  { rechargesID: 6, amount: 100000, day: 6, bouns: 3000 },
  { rechargesID: 7, amount: 200000, day: 7, bouns: 7000 }
];
// The activity clock is IST (see the period helpers below): the site shows
// every time in IST, so "today" flips at midnight there, not at 05:30 IST.
function todayKey(): string {
  return istDayKey(Date.now());
}
async function adminTable(key: string, fallback: { amount: number; weight: number }[]) {
  try {
    const { data } = await sb.from("g21_admin_settings").select("value").eq("key", key).maybeSingle();
    const v = (data as any)?.value;
    if (Array.isArray(v) && v.length >= 2 && v.length <= 12) {
      const clean = v
        .filter((x: any) => x && typeof x.amount === "number" && typeof x.weight === "number")
        .map((x: any) => ({ amount: Number(x.amount), weight: Number(x.weight) }));
      if (clean.length >= 2 && clean.reduce((s: number, p: any) => s + p.weight, 0) > 0) return clean;
    }
  } catch (e) {
    console.log("adminTable", key, e);
  }
  return fallback;
}
// A number kept in g21_admin_settings so the operator can change it from SQL
// without touching this file or redeploying. Missing row, bad JSON or a failed
// query all fall back to the code default.
async function settingNumber(key: string, fallback: number): Promise<number> {
  try {
    const { data } = await sb.from("g21_admin_settings").select("value").eq("key", key).maybeSingle();
    const raw = (data as any)?.value;
    const n = Number(
      raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as any).amount ?? (raw as any).value : raw
    );
    if (Number.isFinite(n) && n >= 0) return n;
  } catch (e) {
    console.log("settingNumber", key, e);
  }
  return fallback;
}
function defaultMoneyTable(): { amount: number; weight: number }[] {
  return MONEY_WHEEL.map((a, i) => ({ amount: a, weight: MONEY_WHEEL_WEIGHTS[i] }));
}
async function wheelPrize(seed: number): Promise<number> {
  const tbl = await adminTable("wheel_invited", WHEEL_PRIZES);
  const total = tbl.reduce((s, p) => s + p.weight, 0);
  const r = rand(seed)() * total;
  let acc = 0;
  for (const p of tbl) {
    acc += p.weight;
    if (r <= acc) return p.amount;
  }
  return 0;
}
async function wheelRow(phone: string) {
  const { data } = await sb.from("g21_wheel").select("*").eq("phone", phone).maybeSingle();
  if (data) return data;
  const init: any = await sb.rpc("g21_wheel_init", { p_phone: phone });
  if (init.error) console.error("g21_wheel_init failed", init.error);
  const { data: fresh } = await sb.from("g21_wheel").select("*").eq("phone", phone).maybeSingle();
  return fresh || { phone, spins: 1, won: 0, last_spin_at: null };
}
async function wheelInfo(phone: string | null) {
  const row = phone ? await wheelRow(phone) : null;
  const spins = Number(row?.spins) || 0;
  const won = Number(row?.won) || 0;
  let records: any[] = [];
  if (phone) {
    const { data } = await sb
      .from("g21_wheel_prizes")
      .select("amount, created_at")
      .eq("phone", phone)
      .order("id", { ascending: false })
      .limit(20);
    records = (data || []).map((r: any) => ({
      userId: 888888 + (hashStr(phone) % 100000),
      userName: "Player" + phone.slice(-4),
      invitedWheelAmount: won,
      prizeAmount: Number(r.amount),
      createTime: fmtTime(new Date(r.created_at))
    }));
  }
  return {
    isOpenInvitedWheel: true,
    isFirstInvitedWheel: false,
    userInvitedWheelCount: spins,
    userInvitedWheelAmount: won,
    invitedWheelTotalPrizeAmount: 500,
    invitedWheelAmountofcodeAmount: 1,
    expiredTime: "",
    diskDisplayAmount: WHEEL_DISK,
    noWinningRandomAmount: [0, 10],
    lastWheelRecordList: records
  };
}
// ---------------- period / downline helpers (IST) ----------------
// the edge runtime is UTC but the site is India: every calendar boundary below
// is computed on the IST wall clock
const IST_OFFSET_MS = 19800000; // 5h30m
function istDayKey(s: string | number | Date): string {
  return new Date(new Date(s).getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}
function istTodayStart(nowMs = Date.now()): Date {
  const ist = new Date(nowMs + IST_OFFSET_MS);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_OFFSET_MS);
}
// accepts "YYYY-MM-DD", "YYYY-MM-DD HH:mm:ss" (IST wall clock, as the pages
// send) and millisecond/second epoch numbers
function parsePeriodValue(v: any): Date | null {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v === "number") return new Date(v < 1e12 ? v * 1000 : v);
  const s = String(v).trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) - IST_OFFSET_MS);
  m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) - IST_OFFSET_MS);
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}
function istRange(body: any): { from: Date; to: Date } {
  const from = parsePeriodValue(body?.startDate) || istTodayStart();
  const to = parsePeriodValue(body?.endDate) || new Date();
  return { from, to };
}
// one single calendar day around "YYYY-MM-DD[ HH:mm:ss]" (the TeamReport picker)
function istDayRange(raw: any): { from: Date; to: Date } {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(raw || ""));
  if (m) {
    const from = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) - IST_OFFSET_MS);
    return { from, to: new Date(from.getTime() + 86400000 - 1) };
  }
  return istRange(raw && typeof raw === "object" ? raw : {});
}
// map g21_orders.game_code onto the category codes the GameStats page matches icons against
function gameCategoryOf(code: string): string {
  const g = String(code || "");
  if (/WinGo|TrxWinGo|Wingo|K3|D5|4D|Bingo|Lotto|MotoRace/i.test(g)) return "lottery";
  if (/Fish|Horse|Racing|Arcade/i.test(g)) return "fish";
  if (/Slot|Electronic|Spade|JILI|PG/i.test(g)) return "slot";
  if (/Live|Casino|Video|RealPerson/i.test(g)) return "video";
  if (/Sport|Cric|Football|Tennis/i.test(g)) return "sport";
  if (/Chess|Card|Rummy/i.test(g)) return "chesscard";
  if (/Mini|Flash/i.test(g)) return "smallgame";
  return "electronic";
}
const GAME_NAME: Record<string, string> = {
  lottery: "Lottery", fish: "Fish", slot: "Slot", video: "Video",
  sport: "Sport", chesscard: "ChessCard", smallgame: "SmallGame", electronic: "Electronic"
};
// commission detail page types: 1 lottery, 2 slots, 3 live, 4 sport, 5 mini, 6 chess
const COMMISSION_TYPES: Array<{ type: number; cat: string; label: string; field: "lottery" | "electronic" | "realPerson" | "physicalEducation" | "chess" }> = [
  { type: 1, cat: "lottery", label: "Lottery", field: "lottery" },
  { type: 2, cat: "slot", label: "Slots", field: "electronic" },
  { type: 3, cat: "video", label: "Casino", field: "realPerson" },
  { type: 4, cat: "sport", label: "Sports", field: "physicalEducation" },
  { type: 5, cat: "smallgame", label: "Mini Games", field: "electronic" },
  { type: 6, cat: "chesscard", label: "Chess", field: "chess" }
];
function rebateTableSorted(): any[] {
  return vipRebateTable().slice().sort((a, b) => a.id - b.id);
}
// phone -> depth map of the whole downline tree (1 = direct, 2 = second tier ...)
async function downlineOf(phone: string, code: string): Promise<Map<string, number>> {
  const { data } = await sb.from("g21_users").select("phone, referral_code, referred_by");
  const rows = (data || []) as any[];
  const children = new Map<string, any[]>();
  for (const u of rows) {
    const k = String(u.referred_by || "").trim();
    if (!k || k === u.phone) continue;
    const arr = children.get(k) || [];
    if (!arr.some((x) => x.phone === u.phone)) arr.push(u);
    children.set(k, arr);
  }
  const out = new Map<string, number>();
  const queue: Array<[string, number]> = [];
  const visit = (k: string, lv: number) => {
    for (const u of children.get(String(k)) || [])
      if (!out.has(u.phone)) { out.set(u.phone, lv); queue.push([u.phone, lv]); }
  };
  visit(phone, 1);
  if (code) visit(code, 1);
  while (queue.length) {
    const p = queue.shift()!;
    visit(p[0], p[1] + 1);
    const u = rows.find((x) => x.phone === p[0]);
    if (u && u.referral_code) visit(String(u.referral_code), p[1] + 1);
  }
  return out;
}
function directFilter(phone: string, code: string): string {
  return code ? "referred_by.eq." + phone + ",referred_by.eq." + code : "referred_by.eq." + phone;
}
// ---------------- activity / vip / promotion data ----------------
// VIP levels grow with everything the player ever deposited, exactly the number
// shown as EXP on the VIP page.
// EXP thresholds straight from the main site's GetVipUserLevelDetail
const VIP_LADDER = [3000, 30000, 400000, 4000000, 20000000, 80000000, 300000000, 1000000000, 5000000000, 9999999999];
const VIP_RELEGATION = [300, 10000, 100000, 1000000, 10000000, 20000000, 50000000, 200000000, 1000000000, 3333333333];
const VIP_DEDUCT = [300, 15000, 200000, 2000000, 10000000, 40000000, 100000000, 400000000, 2000000000, 6666666666];
// level-up gift: 60, 180, 540... (main site VIP1/VIP2 values, x3 per level)
const vipUpGift = (lv: number) => 60 * Math.pow(3, lv - 1);
// monthly cash per level, fixed by the operator: VIP1 30, VIP2 90, VIP3 100,
// VIP4 190, then the original ladder from VIP5 (243, 729, 2,187...)
const VIP_MONTHLY = [30, 90, 100, 190, 243, 729, 2187, 6561, 19683, 59049];
const vipMonthly = (lv: number) => {
  const n = Math.floor(Number(lv) || 0);
  if (n < 1) return 0;
  return VIP_MONTHLY[Math.min(n, VIP_MONTHLY.length) - 1] || 0;
};
// the monthly VIP cash opens again on the 1st of every month: the claim entry
// is scoped to the current (IST) calendar month instead of being one-time
const vipMonthKey = () => new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 7);
const vipMonthlyRef = (lv: number) => lv + ":2:" + vipMonthKey();
// levels whose monthly cash is already taken THIS month. Pre-scope claims
// ("5:2", no month part) count for the month they were made in, so the
// changeover cannot pay the same month twice.
function vipMonthlyClaimed(giftRows: any[]): Set<number> {
  const mk = vipMonthKey();
  const out = new Set<number>();
  for (const g of giftRows || []) {
    const parts = String(g?.ref || "").split(":");
    const lv = Number(parts[0]) || 0;
    if (!lv || parts[1] !== "2") continue;
    if (parts[2] === mk) out.add(lv);
    else if (!parts[2] && g?.created_at) {
      const m = new Date(new Date(g.created_at).getTime() + IST_OFFSET_MS).toISOString().slice(0, 7);
      if (m === mk) out.add(lv);
    }
  }
  return out;
}
const FIRST_DEPOSIT_RATE = 30; // % bonus on the first deposit
const FIRST_DEPOSIT_MAX = 150; // no more than this many rupees
const FIRST_DEPOSIT_HOURS = 12; // claim window after the first deposit
// the seven cash segments of the main site's wheel (the iPhone segment is
// display-only: it sits on the disk but is never drawn, and its odds stay 0
// until the physical prize is funded)
const MONEY_WHEEL = [28, 58, 88, 128, 588, 2000, 10];
const MONEY_WHEEL_WEIGHTS = [57.2, 18, 12, 5, 2, 0.8, 5];
const SPIN_PER_RECHARGE = 300; // every 300 deposited earns one money-wheel spin

async function depositRows(phone: string) {
  const { data } = await sb
    .from("g21_deposits")
    .select("id, amount, state, created_at")
    .eq("phone", phone)
    .order("id", { ascending: true });
  // rewards count real money only: a cancelled or still unpaid order is not a
  // recharge, and the "first deposit" is the first APPROVED one
  return ((data || []) as any[]).filter((r: any) => Number(r.state) === 1);
}
async function depositTotals(phone: string) {
  const rows = await depositRows(phone);
  const today = todayKey();
  const total = rows.reduce((s: number, r: any) => s + Number(r.amount), 0);
  const todaySum = rows
    .filter((r: any) => istDayKey(r.created_at) === today)
    .reduce((s: number, r: any) => s + Number(r.amount), 0);
  return { total, todaySum, count: rows.length, first: rows[0]?.amount ?? 0, firstAt: rows[0]?.created_at ?? null };
}
async function invitedFriends(phone: string, code: string) {
  const filter = code ? `referred_by.eq.${phone},referred_by.eq.${code}` : `referred_by.eq.${phone}`;
  const { data } = await sb
    .from("g21_users")
    .select("phone, total_recharge, created_at")
    .or(filter);
  return (data || []) as any[];
}
function vipLevelFor(exp: number) {
  // zero bet volume = VIP 0: a brand-new user has to reach the VIP 1
  // threshold (3000 EXP) before the level shows
  let lv = 0;
  for (let i = 0; i < VIP_LADDER.length; i++) if (exp >= VIP_LADDER[i]) lv = i + 1;
  return lv;
}
// VIP EXP is the cumulative bet volume (stake of every bet, wins and losses),
// exactly like the main site's 打码量 — not the deposit total
async function totalBet(phone: string | null): Promise<number> {
  if (!phone) return 0;
  const me = await getUser(phone);
  return Number((me as any).totalBet || 0); // getUser maps total_bet -> totalBet
}
// The VIP journal is derived from the bets themselves, so a fresh site that
// only has the base tables still gets the full history: every bet adds
// amount*multiple EXP, crossing a ladder threshold logs a level-up, and at the
// start of every month the month that just ended is measured against the
// level's relegation requirement. A missed requirement deducts EXP and can
// drop the level, exactly like the main site's "level maintenance".
type VipJournal = {
  events: { at: number; type: number; remark: string; experience: number }[];
  exp: number;
  level: number;
  deducted: number;
  monthly: number;
};
async function vipOrderRows(phone: string) {
  const { data } = await sb
    .from("g21_orders")
    .select("amount, multiple, created_at")
    .eq("phone", phone)
    .order("created_at", { ascending: true });
  return (data || []) as any[];
}
const vipMonthOf = (ms: number) => new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 7);
const vipMonthStart = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, 1) - IST_OFFSET_MS;
};
const vipNextMonth = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
};
function vipJournal(orders: any[], totalBet: number): VipJournal {
  const rows = orders
    .map((o) => ({
      at: new Date(o.created_at).getTime(),
      exp: Math.round(Number(o.amount || 0) * Number(o.multiple || 1))
    }))
    .filter((o) => Number.isFinite(o.at) && o.exp > 0)
    .sort((a, b) => a.at - b.at);
  const events: VipJournal["events"] = [];
  let exp = 0;
  let level = 0;
  let deducted = 0;
  let monthly = 0;
  if (!rows.length) return { events, exp: Math.max(0, Math.round(totalBet)), level: vipLevelFor(totalBet), deducted, monthly };
  const byMonth = new Map<string, { at: number; exp: number }[]>();
  for (const r of rows) {
    const k = vipMonthOf(r.at);
    if (!byMonth.has(k)) byMonth.set(k, []);
    byMonth.get(k)!.push(r);
  }
  const nowKey = vipMonthOf(Date.now());
  monthly = (byMonth.get(nowKey) || []).reduce((s, r) => s + r.exp, 0);
  let key = vipMonthOf(rows[0].at);
  let prevKey: string | null = null;
  while (key <= nowKey) {
    // settle the month that just ended before counting this month's bets
    if (prevKey && level > 0) {
      const earned = (byMonth.get(prevKey) || []).reduce((s, r) => s + r.exp, 0);
      const req = VIP_RELEGATION[level - 1];
      // the main site runs its maintenance at 01:00 IST on the 1st
      const at = vipMonthStart(key) + 3600000;
      if (earned >= req) {
        events.push({ at, type: 3, remark: "", experience: 0 });
      } else {
        const deduct = VIP_DEDUCT[level - 1];
        exp = Math.max(0, exp - deduct);
        deducted += deduct;
        const after = vipLevelFor(exp);
        const pct = req > 0 ? Math.round((earned / req) * 10000) / 100 : 0;
        events.push({ at, type: 4, remark: String(pct), experience: -deduct });
        if (after < level) {
          events.push({ at: at + 60000, type: 8, remark: String(after), experience: 0 });
          level = after;
        }
      }
    }
    for (const r of byMonth.get(key) || []) {
      exp += r.exp;
      const lv = vipLevelFor(exp);
      if (lv > level) {
        events.push({ at: r.at, type: 5, remark: String(lv), experience: 0 });
        level = lv;
      }
    }
    prevKey = key;
    key = vipNextMonth(key);
  }
  // the profile's total_bet is the source of truth for what is left after the
  // deductions (it also covers a bet path that did not write g21_orders)
  const settled = Math.max(0, Math.round(totalBet - deducted));
  return { events, exp: settled, level: vipLevelFor(settled), deducted, monthly };
}
async function vipState(phone: string, user?: any) {
  const me = user || (await getUser(phone));
  const total = Number((me as any)?.totalBet ?? (me as any)?.total_bet ?? 0);
  const journal = vipJournal(await vipOrderRows(phone), total);
  return journal;
}
// remember the deductions on the user row so the VIP badge in the header reads
// the same level without replaying every bet (works even if an older project
// has no vip_deducted column: the update simply does nothing)
async function settleVipDeductions(phone: string, deducted: number) {
  try {
    const { data } = await sb.from("g21_users").select("vip_deducted").eq("phone", phone).maybeSingle();
    if (!data) return;
    const cur = Number((data as any).vip_deducted || 0);
    if (Math.abs(cur - deducted) > 0.5)
      await sb.from("g21_users").update({ vip_deducted: deducted }).eq("phone", phone);
  } catch {
    // column not present yet on a brand-new project: the VIP pages still work
  }
}
async function vipUser(phone: string) {
  const me = await getUser(phone);
  const st = await vipState(phone, me);
  await settleVipDeductions(phone, st.deducted);
  return {
    userId: 888888 + (hashStr(phone) % 100000),
    vipLevel: st.level,
    nickName: me.nickName,
    exp: st.exp,
    settlementDate: 5 // main site pays out on the 5th
  };
}
// main site's per-level rebate rates (fraction of the stake), ids are the VIP
// level. They are the first downline tier of the Rebate Ratio page, so the rate
// the commission panel pays is the rate that page publishes: lottery/chess
// 0.6% -> 1.4%, slots/live/sports 0.3% -> 0.7% from level 0 to level 10.
function vipRebateTable() {
  const lottery = [0.006, 0.007, 0.0075, 0.008, 0.0085, 0.009, 0.01, 0.011, 0.012, 0.013, 0.014];
  const slots = [0.003, 0.0035, 0.00375, 0.004, 0.00425, 0.0045, 0.005, 0.0055, 0.006, 0.0065, 0.007];
  return lottery.map((l, id) => ({
    id,
    electronic: slots[id],
    realPerson: slots[id],
    physicalEducation: slots[id],
    lottery: l,
    chess: l,
    rechargeRate: 0,
    dayMaxWithdrawLimit: 0
  }));
}
// main site's rebate-ratio ladder (Promotion -> Rebate Ratio), served verbatim:
// for every partner level (0-10) the percentage paid on the betting of each
// downline tier (1-6), by game category. Ids follow the reference API, so the
// five tabs and their rows match the main site number for number.
const REBATE_RATIO_TABLES: Array<{ type: number; rows: number[][] }> = [
  { type: 1, rows: [
    [0.6, 0.18, 0.054, 0.0162, 0.00486, 0.001458],
    [0.7, 0.245, 0.08575, 0.030012, 0.010504, 0.003677],
    [0.75, 0.28125, 0.105469, 0.039551, 0.014832, 0.005562],
    [0.8, 0.32, 0.128, 0.0512, 0.02048, 0.008192],
    [0.85, 0.36125, 0.153531, 0.065251, 0.027732, 0.011786],
    [0.9, 0.405, 0.18225, 0.082013, 0.036906, 0.016608],
    [1, 0.5, 0.25, 0.125, 0.0625, 0.03125],
    [1.1, 0.605, 0.33275, 0.183013, 0.100657, 0.055361],
    [1.2, 0.72, 0.432, 0.2592, 0.15552, 0.093312],
    [1.3, 0.845, 0.54925, 0.357013, 0.232058, 0.150838],
    [1.4, 0.98, 0.686, 0.4802, 0.33614, 0.235298],
  ] },
  { type: 2, rows: [
    [0.3, 0.09, 0.027, 0.0081, 0.00243, 0.000729],
    [0.35, 0.1225, 0.042875, 0.015006, 0.005252, 0.001838],
    [0.375, 0.140625, 0.052734, 0.019775, 0.007416, 0.002781],
    [0.4, 0.16, 0.064, 0.0256, 0.01024, 0.004096],
    [0.425, 0.180625, 0.076766, 0.032625, 0.013866, 0.005893],
    [0.45, 0.2025, 0.091125, 0.041006, 0.018453, 0.008304],
    [0.5, 0.25, 0.125, 0.0625, 0.03125, 0.015625],
    [0.55, 0.3025, 0.166375, 0.091506, 0.050328, 0.027681],
    [0.6, 0.36, 0.216, 0.1296, 0.07776, 0.046656],
    [0.65, 0.4225, 0.274625, 0.178506, 0.116029, 0.075419],
    [0.7, 0.49, 0.343, 0.2401, 0.16807, 0.117649],
  ] },
  { type: 3, rows: [
    [0.3, 0.09, 0.027, 0.0081, 0.00243, 0.000729],
    [0.35, 0.1225, 0.042875, 0.015006, 0.005252, 0.001838],
    [0.375, 0.140625, 0.052734, 0.019775, 0.007416, 0.002781],
    [0.4, 0.16, 0.064, 0.0256, 0.01024, 0.004096],
    [0.425, 0.180625, 0.076766, 0.032625, 0.013866, 0.005893],
    [0.45, 0.2025, 0.091125, 0.041006, 0.018453, 0.008304],
    [0.5, 0.25, 0.125, 0.0625, 0.03125, 0.015625],
    [0.55, 0.3025, 0.166375, 0.091506, 0.050328, 0.027681],
    [0.6, 0.36, 0.216, 0.1296, 0.07776, 0.046656],
    [0.65, 0.4225, 0.274625, 0.178506, 0.116029, 0.075419],
    [0.7, 0.49, 0.343, 0.2401, 0.16807, 0.117649],
  ] },
  { type: 4, rows: [
    [0.3, 0.09, 0.027, 0.0081, 0.00243, 0.000729],
    [0.35, 0.1225, 0.042875, 0.015006, 0.005252, 0.001838],
    [0.375, 0.140625, 0.052734, 0.019775, 0.007416, 0.002781],
    [0.4, 0.16, 0.064, 0.0256, 0.01024, 0.004096],
    [0.425, 0.180625, 0.076766, 0.032625, 0.013866, 0.005893],
    [0.45, 0.2025, 0.091125, 0.041006, 0.018453, 0.008304],
    [0.5, 0.25, 0.125, 0.0625, 0.03125, 0.015625],
    [0.55, 0.3025, 0.166375, 0.091506, 0.050328, 0.027681],
    [0.6, 0.36, 0.216, 0.1296, 0.07776, 0.046656],
    [0.65, 0.4225, 0.274625, 0.178506, 0.116029, 0.075419],
    [0.7, 0.49, 0.343, 0.2401, 0.16807, 0.117649],
  ] },
  { type: 6, rows: [
    [0.6, 0.18, 0.054, 0.0162, 0.00486, 0.001458],
    [0.7, 0.245, 0.08575, 0.030012, 0.010504, 0.003677],
    [0.75, 0.28125, 0.105469, 0.039551, 0.014832, 0.005562],
    [0.8, 0.32, 0.128, 0.0512, 0.02048, 0.008192],
    [0.85, 0.36125, 0.153531, 0.065251, 0.027732, 0.011786],
    [0.9, 0.405, 0.18225, 0.082013, 0.036906, 0.016608],
    [1, 0.5, 0.25, 0.125, 0.0625, 0.03125],
    [0.55, 0.3025, 0.166375, 0.091506, 0.050328, 0.027681],
    [0.6, 0.36, 0.216, 0.1296, 0.07776, 0.046656],
    [0.65, 0.4225, 0.274625, 0.178506, 0.116029, 0.075419],
    [0.7, 0.49, 0.343, 0.2401, 0.16807, 0.117649],
  ] },
];
function rebateRatioTable(type: number) {
  const def = REBATE_RATIO_TABLES.find((x) => x.type === type) || REBATE_RATIO_TABLES[0];
  return def.rows.map((vals, lv) => ({
    type: def.type,
    rebate_Lv: lv,
    rebateLevels: vals.map((v, i) => ({ levelId: i + 1, amount: v.toFixed(6) }))
  }));
}
// the swipable VIP ladder (GetVipUserLevelDetail): one card per level
function vipLadder(exp: number, monthly: number = 0) {
  const lv = vipLevelFor(exp);
  // the main site returns the same currentExp for every card; the relegation
  // line is one user value repeated on all rows: EXP earned this month
  const relegationExp = monthly;
  return VIP_LADDER.map((thr, i) => {
    const id = i + 1;
    return {
      id,
      vipName: "VIP" + id,
      status: id <= lv ? 2 : 1,
      currentExp: exp,
      upgrade: thr,
      relegationExp,
      relegation: VIP_RELEGATION[i],
      deductExp: VIP_DEDUCT[i],
      amount: 1,
      upgradeStatus: id <= lv ? 2 : 0
    };
  });
}
// EXP earned since the 1st of the current month: the "Level maintenance"
// progress the main site shows on the current level card. Like on the main
// site it is the bet volume this month (wins + losses), not the recharges.
async function monthlyExp(phone: string) {
  const start = new Date();
  start.setDate(1);
  start.setHours(0, 0, 0, 0);
  const { data } = await sb
    .from("g21_orders")
    .select("amount, multiple")
    .eq("phone", phone)
    .gte("created_at", start.toISOString());
  return ((data || []) as any[]).reduce(
    (s, r) => s + Number(r.amount || 0) * Number(r.multiple || 1),
    0
  );
}
// Monthly VIP level maintenance ("Level maintenance" on the VIP card). The
// verdict is derived from the bet history (vipJournal), so a month that fell
// short already shows on the page. This sweep writes the cached running total
// in g21_users.vip_deducted that the header badge reads: without it a player
// who never opens the VIP page keeps the old level. It runs once a day per
// instance and only writes when the number actually moved.
let VIP_SETTLE_CHECKED = 0;
async function maybeVipMaintenance() {
  if (Date.now() - VIP_SETTLE_CHECKED < 60 * 60 * 1000) return;
  VIP_SETTLE_CHECKED = Date.now();
  try {
    const day = new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10);
    const { data } = await sb
      .from("g21_admin_settings")
      .select("value")
      .eq("key", "vip_settle_day")
      .maybeSingle();
    if (String((data as any)?.value || "") === day) return;
    // stamp first: another instance that reads the same day skips the sweep
    await sb
      .from("g21_admin_settings")
      .upsert({ key: "vip_settle_day", value: day }, { onConflict: "key" });
    const { data: users } = await sb
      .from("g21_users")
      .select("phone, total_bet")
      .limit(500);
    for (const u of (users || []) as any[]) {
      try {
        const j = vipJournal(await vipOrderRows(String(u.phone)), Number(u.total_bet || 0));
        if (j.deducted > 0) await settleVipDeductions(String(u.phone), j.deducted);
      } catch {
        // one player's history must not stop the rest of the sweep
      }
    }
  } catch (e) {
    console.error("vip maintenance unavailable", e);
  }
}
// "Benefits level" panel (GetListVipLevel): the perks of one requested level,
// same 5 rows the main site returns (names shown via i18n wealName1..5)
function vipWeal(level: number) {
  return [
    { id: 1, name: "升级礼包", description: "每个账号只能领取一次", integral: 0, balance: vipUpGift(level), rate: 0.0 },
    { id: 2, name: "每月奖励", description: "每个账号每月只能领取一次", integral: 0, balance: vipMonthly(level), rate: 0.0 },
    { id: 3, name: "充值奖励", description: "每次充值都可以获得奖励", integral: 0, balance: 0, rate: 0.0 },
    { id: 4, name: "保险箱", description: "增加保险箱的额外收益", integral: 0, balance: 0, rate: 0.0 },
    // main site: the wash-code rate grows 0.05 per level (VIP2 -> 0.1)
    { id: 5, name: "洗码率", description: "增加洗码反水的额外收益", integral: 0, balance: 0, rate: 0.05 * level }
  ];
}
async function signStats(phone: string) {
  const { data } = await sb
    .from("g21_signins")
    .select("day, amount")
    .eq("phone", phone)
    .order("day", { ascending: false })
    .limit(60);
  const rows = (data || []) as any[];
  const days = rows.map((r: any) => String(r.day));
  const sum = rows.reduce((s: number, r: any) => s + Number(r.amount), 0);
  const now = Date.now();
  const todayStr = todayKey();
  const hasToday = days.indexOf(todayStr) >= 0;
  // a streak keeps counting from today (or from yesterday when today is not done)
  let streak = 0;
  for (let i = hasToday ? 0 : 1; i < 60; i++) {
    const key = istDayKey(now - i * 86400000);
    if (days.indexOf(key) >= 0) streak++;
    else break;
  }
  return { today: hasToday, count: streak, sum, days };
}
// The attendance streak: day N's bonus is only paid when the player has
// deposited that day's amount TODAY (day 1: ₹200 -> ₹5, day 2: ₹1000 -> ₹18,
// then the reference table's higher tiers). Skipping a day breaks the streak,
// so the next check-in starts again at day 1 -- there is no credit without the
// matching deposit, which is what keeps the streak honest.
async function attendanceState(phone: string) {
  const [st, deps] = await Promise.all([signStats(phone), depositTotals(phone)]);
  // the seven-day cycle: after day 7 it starts over at day 1
  const nextDay = (st.count % SIGN_TIERS.length) + 1;
  // days already checked in inside the running cycle (the sign-in row is the
  // proof, no reward ledger needed): 3 days done -> day 1..3 are marked claimed
  const cycleDone = st.count === 0 ? 0 : ((st.count - 1) % SIGN_TIERS.length) + 1;
  const tier = SIGN_TIERS[nextDay - 1];
  const ready = !st.today && deps.todaySum >= tier.amount;
  return { st, deps, cycleDone, nextDay, tier, ready };
}
// daily attendance: record today's check-in and pay out the day's reward
async function doSignIn(phone: string) {
  const a = await attendanceState(phone);
  if (a.st.today) return { code: 1, msg: "You have already checked in today", data: null };
  const tier = a.tier;
  // no deposit of the day's amount, no check-in: the streak is not extended
  if (a.deps.todaySum < tier.amount)
    return {
      code: 1,
      msg:
        "Deposit \u20b9" + tier.amount + " today to check in on day " + a.nextDay +
        " (you have deposited \u20b9" + Math.floor(a.deps.todaySum) + " today)",
      data: null
    };
  const amount = tier.bouns;
  // the row is keyed by the IST date the player sees, so a check-in at 01:00 IST
  // counts as that day and not as the previous UTC day
  const res: any = await sb.rpc("g21_signin", {
    p_phone: phone,
    p_amount: amount,
    p_day: todayKey()
  });
  if (!res.data?.ok) return { code: 1, msg: "You have already checked in today", data: null };
  await sb
    .from("g21_gift_claims")
    .insert({ phone, kind: "signin-tier", ref: String(tier.rechargesID), amount })
    .then(() => {});
  return env({
    amount,
    day: a.nextDay,
    balance: res.data?.balance,
    needToday: tier.amount,
    depositedToday: a.deps.todaySum,
    signIn: { signCount: a.nextDay }
  });
}
async function moneyWheelPrize(seed: number): Promise<number> {
  const tbl = await adminTable("wheel_money", defaultMoneyTable());
  const total = tbl.reduce((s, p) => s + p.weight, 0);
  const r = rand(seed)() * total;
  let acc = 0;
  for (const p of tbl) {
    acc += p.weight;
    if (r <= acc) return p.amount;
  }
  return tbl[0]?.amount ?? 0;
}
// Wheel Spin tasks: same-day cumulative deposit earns a daily spin batch
// (the main site's "reaches {amount} on the same day -> {n} chances" rule,
// valid for the day only, no rollover)
// same-day deposit thresholds, main site's table (ascending; the wheel page
// shows them top-down; each reached threshold adds its spins (cumulative)
const TURN_TASKS = [
  { taskType: 2, targetAmount: 500, rotateNum: 1 },
  { taskType: 2, targetAmount: 1000, rotateNum: 1 },
  { taskType: 2, targetAmount: 2000, rotateNum: 1 },
  { taskType: 2, targetAmount: 5000, rotateNum: 2 },
  { taskType: 2, targetAmount: 10000, rotateNum: 3 },
  { taskType: 2, targetAmount: 50000, rotateNum: 4 },
  { taskType: 2, targetAmount: 100000, rotateNum: 5 }
];
function turnsForToday(sum: number): number {
  let n = 0;
  for (const t of TURN_TASKS) if (sum >= t.targetAmount) n += t.rotateNum;
  return n;
}
async function moneyWheelSpins(phone: string | null) {
  if (!phone) return { earned: 0, used: 0, surplus: 0 };
  const d = await depositTotals(phone);
  const earned = turnsForToday(d.todaySum);
  const { data } = await sb
    .from("g21_turntable")
    .select("used, last_day")
    .eq("phone", phone)
    .maybeSingle();
  const today = new Date().toISOString().slice(0, 10);
  const used = String(data?.last_day || "").slice(0, 10) === today ? Number(data?.used || 0) : 0;
  return { earned, used, surplus: Math.max(0, earned - used) };
}

async function rewardEvents(phone: string) {
  // every rupee the player was given by an activity, in one list
  const rows: any[] = [];
  const add = (list: any[], type: number, title: string) => {
    for (const r of list || []) rows.push({ type, title, amount: Number(r.amount || 0), at: String(r.created_at || "") });
  };
  const [rb, wp, tp, sn, tc, gc] = await Promise.all([
    sb.from("g21_referral_bonus").select("amount, created_at").or(`referrer.eq.${phone},referred.eq.${phone}`),
    sb.from("g21_wheel_prizes").select("amount, created_at").eq("phone", phone),
    sb.from("g21_turntable_prizes").select("amount, created_at").eq("phone", phone),
    sb.from("g21_signins").select("amount, created_at").eq("phone", phone),
    sb.from("g21_task_claims").select("amount, created_at").eq("phone", phone),
    sb.from("g21_gift_claims").select("kind, amount, created_at").eq("phone", phone)
  ]);
  add(rb.data as any[], 20, "Invitation bonus");
  add(wp.data as any[], 119, "Invite Wheel");
  add(tp.data as any[], 130, "Turntable");
  add(sn.data as any[], 7, "Attendance bonus");
  add(tc.data as any[], 20, "Invitation bonus");
  add(((gc.data || []) as any[]).filter((g) => g.kind !== "signin-tier"), 3, "Gift");
  return rows;
}
async function rewardSummary(phone: string) {
  const rows = await rewardEvents(phone);
  const today = todayKey();
  const todaySum = rows
    .filter((r) => istDayKey(r.at) === today)
    .reduce((s, r) => s + r.amount, 0);
  const total = rows.reduce((s, r) => s + r.amount, 0);
  return { todayRewards: todaySum, totalRewards: total };
}
async function claimableSummary(phone: string, referralCode: string) {
  const [friends, signins, me, taskClaims, giftClaims, deps] = await Promise.all([
    invitedFriends(phone, referralCode),
    signStats(phone),
    getUser(phone),
    sb.from("g21_task_claims").select("task_id").eq("phone", phone),
    sb.from("g21_gift_claims").select("kind, ref, created_at").eq("phone", phone),
    depositTotals(phone)
  ]);
  const claimedTasks = new Set(((taskClaims.data || []) as any[]).map((c: any) => Number(c.task_id)));
  const gifts = new Set(((giftClaims.data || []) as any[]).map((g: any) => g.kind + ":" + g.ref));
  const tasks = TASK_TABLE.filter((t) => {
    if (t.taskID === 1 || claimedTasks.has(t.taskID)) return false;
    const done = friends.filter((f: any) => Number(f.total_recharge || 0) >= t.rechargeAmount).length;
    return done >= t.taskPeople;
  });
  const lv = vipLevelFor(Number((me as any).totalBet || 0));
  const vipReady: number[] = [];
  const vipMonthDone = vipMonthlyClaimed(
    ((giftClaims.data || []) as any[]).filter((g: any) => g.kind === "vip")
  );
  for (let i = 1; i <= lv; i++)
    if (!gifts.has("vip:" + i + ":1") || !vipMonthDone.has(i)) vipReady.push(i);
  const firstBonus = Math.min(FIRST_DEPOSIT_MAX, Math.round((Number(deps.first) * FIRST_DEPOSIT_RATE) / 100));
  const firstReady = firstBonus > 0 && !gifts.has("first-deposit:first");
  const packs = [
    { id: "pack-1", need: 100, amount: 10 },
    { id: "pack-2", need: 500, amount: 30 },
    { id: "pack-3", need: 2000, amount: 120 }
  ].filter((p) => deps.total >= p.need && !gifts.has("gift-pack:" + p.id));
  const wheel = await wheelRow(phone);
  // attendance is claimable only when today's deposit already reached the
  // amount the current streak day asks for
  const attDay = (signins.count % SIGN_TIERS.length) + 1;
  const attendanceReady = !signins.today && deps.todaySum >= SIGN_TIERS[attDay - 1].amount;
  return {
    tasks,
    vipReady,
    firstBonus,
    firstReady,
    packs,
    spins: Number(wheel.spins) || 0,
    signedToday: signins.today,
    attendanceReady,
    attendanceDay: attDay,
    attendanceNeed: SIGN_TIERS[attDay - 1].amount
  };
}

// bet history rows: the BetRecords page reads a wider set of names than the
// in-game history, so every row carries both
const BET_TYPE_VALUE: Record<string, number> = {
  WinGo: 1,
  TrxWinGo: 13,
  D5: 5,
  K3: 9,
  MotoRace: 17,
  VideoWinGo: 23
};
function betRecordRow(o: any) {
  const stake = Number(o.amount) * Number(o.multiple);
  const won = Number(o.win_llose);
  const fam = familyOf(o.game_code) || "WinGo";
  const res = String(o.result_number ?? "");
  const premium =
    fam === "MotoRace"
      ? res.split(",").filter(Boolean).map(Number)
      : res.split("").filter((c) => /\d/.test(c)).map(Number);
  const settled = Number(o.state) === 1;
  // tax = the platform 4% cut of the winning amount, shown as "Tax" on the row.
  // win_llose is the profit already after the cut, so the cut is
  // won * (1-pf)/pf — derived from the actual credited amount, not the nominal
  // rate stored at bet time (for colours red can be stored 1.5 while the round
  // paid 2.0).
  const pf = payoutFee(o.game_code);
  const tax = settled && won > 0 ? Math.round(won * ((1 - pf) / pf) * 100) / 100 : 0;
  // the result colour of the drawn number (WinGo family)
  const seq = Number(String(o.issue_number).slice(-8));
  const colour =
    (fam === "WinGo" || fam === "TrxWinGo" || fam === "VideoWinGo") && Number.isFinite(seq)
      ? String(pickDraw(String(o.game_code), seq).color ?? "")
      : "";
  return {
    id: o.id,
    playType: o.play_type,
    color: colour,
    colour,
    orderNo: "G21" + o.id,
    orderNumber: "G21" + o.id,
    issueNumber: String(o.issue_number),
    gameCode: o.game_code,
    gameName: String(o.game_code).replace(/_/g, " "),
    typeValue: BET_TYPE_VALUE[fam] ?? 1,
    nameCode: fam === "K3" ? 3 : fam === "D5" ? 5 : 1,
    // the record's right-hand total is winLoseAmount + amount, so amount must
    // be the total stake ("what they spent"), not the per-unit price
    amount: stake,
    unitAmount: Number(o.amount),
    // "Amount After Tax": the net payout (stake + taxed win) the wallet got;
    // the record detail prints it in red next to the "Tax" line
    realAmount: settled ? stake + won : 0,
    betMultiple: Number(o.multiple),
    multiple: Number(o.multiple),
    betContent: o.play_bet ? String(o.play_type) + "_" + String(o.play_bet) : String(o.play_type),
    betMethod: 1,
    number: res,
    premium,
    sum: fam === "K3" ? premium.reduce((x: number, y: number) => x + y, 0) : 0,
    winAmount: won > 0 ? stake + won : 0,
    totalAmount: won > 0 ? stake + won : 0,
    win_llose: won,
    winLoseAmount: won,
    // the P/L column shows what the wallet was credited on a win (stake + net,
    // i.e. "how much he got"), and the stake lost on a loss; the row renders its
    // own + / - sign, so this stays unsigned
    profitAmount: won > 0 ? stake + won : Math.abs(won),
    energyBonusAmount: 0,
    fee: tax,
    // "Amount After Tax": the net payout (stake + taxed win) the wallet got
    realAmountTax: settled ? stake + won : 0,
    status: o.state === 1 ? 1 : o.state === 0 ? 2 : 0,
    state: o.state,
    // the record list binds addTime as the row timestamp
    addTime: fmtTime(new Date(o.created_at)),
    createTime: fmtTime(new Date(o.created_at)),
    betTime: new Date(o.created_at).getTime()
  };
}
async function orderPage(phone: string, gameCode: string | null, pageNo: number, pageSize: number) {
  await settlePhone(phone);
  let q: any = sb.from("g21_orders").select("*", { count: "exact" }).eq("phone", phone);
  if (gameCode) q = q.eq("game_code", gameCode);
  const { data, count } = await q
    .order("id", { ascending: false })
    .range((pageNo - 1) * pageSize, pageNo * pageSize - 1);
  return {
    list: ((data || []) as any[]).map(betRecordRow),
    pageNo,
    totalPage: Math.max(1, Math.ceil((count || 0) / pageSize)),
    totalCount: count || 0
  };
}

// daily / weekly activity tasks ("DailyTasks")
const DAILY_TASKS = [
  { configId: 101, type: "day", taskTitle: "Play 1 game today", target: 1, award: 5, metric: "bets" },
  { configId: 102, type: "day", taskTitle: "Bet ₹500 today", target: 500, award: 20, metric: "stake" },
  { configId: 103, type: "day", taskTitle: "Deposit ₹200 today", target: 200, award: 30, metric: "deposit" },
  { configId: 201, type: "week", taskTitle: "Deposit ₹1,000 this week", target: 1000, award: 120, metric: "depositWeek" },
  { configId: 202, type: "week", taskTitle: "Bet ₹5,000 this week", target: 5000, award: 200, metric: "stakeWeek" }
] as const;
async function activityProgress(phone: string) {
  const now = new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const weekStart = new Date(now.getTime() - now.getDay() * 86400000).toISOString();
  const { data: orders } = await sb
    .from("g21_orders")
    .select("amount, multiple, created_at")
    .eq("phone", phone)
    .gte("created_at", weekStart);
  const rows = (orders || []) as any[];
  const today = rows.filter((o: any) => String(o.created_at) >= dayStart);
  const stake = (list: any[]) => list.reduce((s: number, o: any) => s + Number(o.amount) * Number(o.multiple), 0);
  const deps = await depositRows(phone);
  const sum = (list: any[]) => list.reduce((s: number, d: any) => s + Number(d.amount), 0);
  return {
    bets: today.length,
    stake: stake(today),
    deposit: sum(deps.filter((d: any) => String(d.created_at) >= dayStart)),
    stakeWeek: stake(rows),
    depositWeek: sum(deps.filter((d: any) => String(d.created_at) >= weekStart))
  };
}
async function dailyTaskList(phone: string, kind: "day" | "week") {
  const prog: any = await activityProgress(phone);
  const { data: claims } = await sb
    .from("g21_gift_claims")
    .select("ref")
    .eq("phone", phone)
    .eq("kind", "daily-task");
  const got = new Set(((claims || []) as any[]).map((c: any) => String(c.ref)));
  return DAILY_TASKS.filter((t) => t.type === kind).map((t) => {
    const value = Number(prog[t.metric] || 0);
    const done = value >= t.target;
    const received = got.has(String(t.configId));
    return {
      configId: t.configId,
      type: t.type,
      taskTitle: t.taskTitle,
      taskAwardAmount: t.award,
      displayRewardMinAmount: t.award,
      displayRewardMaxAmount: t.award,
      target: t.target,
      progress: Math.min(value, t.target),
      percentage: Math.min(100, Math.round((value / t.target) * 100)),
      status: received ? 3 : done ? 1 : 2,
      isReceiveButtonHidden: received,
      isReceive: received ? 1 : 0,
      isFinshed: done
    };
  });
}
async function claimDailyTask(phone: string, configId: number) {
  const task = DAILY_TASKS.find((t) => t.configId === configId);
  if (!task) return { code: 1, msg: "Task not found", data: null };
  const prog: any = await activityProgress(phone);
  if (Number(prog[task.metric] || 0) < task.target)
    return { code: 1, msg: "Task is not finished yet", data: null };
  const res: any = await sb.rpc("g21_gift_claim", {
    p_phone: phone,
    p_kind: "daily-task",
    p_ref: String(configId),
    p_amount: task.award
  });
  if (!res.data?.ok) return { code: 1, msg: "Already received", data: null };
  return env({ amount: task.award, balance: res.data?.balance });
}

// ---------- withdrawals ----------
const bankNameOf = (payload: any) => {
  if (payload?.bankName) return payload.bankName;
  const id = Number(payload?.bankid || 0);
  const byId = MAIN_BANKS.find((b) => b.id === id);
  if (byId) return byId.name;
  // accounts saved straight from the card form carry an IFSC instead of a bank id
  const ifsc = String(payload?.ifsc || payload?.ifsccode || "").toUpperCase();
  const byIfsc = MAIN_BANKS.find((b) => b.ifsc && ifsc.startsWith(b.ifsc));
  if (byIfsc) return byIfsc.name;
  return ifsc ? "Bank Card" : "";
};

const WITHDRAW_TYPES: {
  withdrawID: number;
  withdrawName: string;
  withdrawType: number;
  recommandWithAmount: string;
  isAdd: number;
  withBeforeImgUrl: string;
  withAfterImgUrl: string;
  need100: boolean;
}[] = [
  // card withdrawals keep the classic flow (admin pays out, states 0..14)
  {
    withdrawID: 1,
    withdrawName: "BANK CARD",
    withdrawType: 1,
    recommandWithAmount: "200,500,1000,3000,5000,10000,20000,50000",
    isAdd: 0,
    withBeforeImgUrl: "https://ossimg.91admin123admin.com/91club/payNameIcon/WithBeforeImgIcon_2023091218325895iy.png",
    withAfterImgUrl: "https://ossimg.91admin123admin.com/91club/payNameIcon/WithBeforeImgIcon2_20230912183258ejvp.png",
    need100: false
  },
  // the UPI withdrawal channel is C2C (type 20): the user receives the
  // transfer on their own UPI and confirms once the money lands
  {
    withdrawID: 20,
    withdrawName: "UPI",
    withdrawType: 20,
    recommandWithAmount: "200,500,1000,3000,5000,10000,20000,50000",
    isAdd: 0,
    withBeforeImgUrl: "https://ossimg.91admin123admin.com/91club/payNameIcon/WithBeforeImgIcon_20250802174129mtui.png",
    withAfterImgUrl: "https://ossimg.91admin123admin.com/91club/payNameIcon/WithBeforeImgIcon2_20250802174129gfnw.png",
    need100: false
  },
  // USDT withdrawals: the player binds a TRC20/BEP20 address once, then asks
  // for rupees and the page shows the USDT amount at the same 103/USDT rate the
  // deposit uses. The operator pays the transfer and marks it done.
  {
    withdrawID: 3,
    withdrawName: "USDT",
    withdrawType: 3,
    recommandWithAmount: "200,500,1000,3000,5000,10000,20000,50000",
    isAdd: 0,
    // own icon: a remote one can disappear and leave a broken tile
    withBeforeImgUrl: "/assets/png/usdt-CLUV05IT.png",
    withAfterImgUrl: "/assets/png/usdt-CLUV05IT.png",
    need100: false
  }
];
const WITHDRAW_MIN = 100;
const WITHDRAW_MAX = 100000;
// USDT payouts: the player is paid in USDT, valued at the same rate a deposit
// buys (10 USDT = 1030), so ₹1030 asks for exactly 10 USDT. bankID values are
// what the "Select main network" picker sends back.
const USDT_WITHDRAW_RATE = 103;
// a payout smaller than 10 USDT (1030) is eaten by network fees, so the USDT
// channel keeps the same floor the deposit side uses
const USDT_WITHDRAW_MIN = 1030;
// payout band per channel. The page prints these as the amount hint and blocks
// the submit button outside them, so the numbers live in one place and the
// server refuses the same range a crafted request would try to bypass.
const WITHDRAW_LIMITS: Record<number, { min: number; max: number }> = {
  1: { min: 110, max: 100000 }, // bank card
  2: { min: 500, max: 50000 }, // legacy UPI
  20: { min: 500, max: 50000 }, // UPI (C2C)
  3: { min: USDT_WITHDRAW_MIN, max: 100000 }, // USDT
  10: { min: USDT_WITHDRAW_MIN, max: 100000 } // USDT variant used by the page
};
const withdrawLimitFor = (t?: number) =>
  WITHDRAW_LIMITS[Number(t) || 1] || WITHDRAW_LIMITS[1];
const USDT_WITHDRAW_NETS: { bankID: number; net: string; bankName: string; verify: RegExp }[] = [
  { bankID: 36, net: "TRC20", bankName: "TRC", verify: /^T[1-9A-HJ-NP-Za-km-z]{33}$/ },
  { bankID: 42, net: "BEP20", bankName: "BEP20", verify: /^0x[0-9a-fA-F]{40}$/ }
];
const usdtWithdrawNet = (bankID: number) =>
  USDT_WITHDRAW_NETS.find((n) => n.bankID === Number(bankID)) || null;
// a TRON address is base58check: 0x41 + 20 bytes + 4 bytes of double-SHA256.
// A plain regex would accept a mistyped address (bad checksum) and the payout
// would be lost, so the checksum is verified here before anything is saved.
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
}
async function isTronAddress(addr: string): Promise<boolean> {
  if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(addr)) return false;
  const out: number[] = [];
  let num = 0n;
  for (const ch of addr) {
    const i = B58.indexOf(ch);
    if (i < 0) return false;
    num = num * 58n + BigInt(i);
  }
  while (num > 0n) {
    out.unshift(Number(num & 0xffn));
    num >>= 8n;
  }
  // leading '1's are leading zero bytes
  let zeros = 0;
  while (zeros < addr.length && addr[zeros] === "1") zeros++;
  const bytes = Uint8Array.from([...new Array(zeros).fill(0), ...out]);
  if (bytes.length !== 25 || bytes[0] !== 0x41) return false;
  const a = await sha256(bytes.slice(0, 21));
  const b = await sha256(a);
  for (let i = 0; i < 4; i++) if (b[i] !== bytes[21 + i]) return false;
  return true;
}
const maskAddr = (s: string) =>
  s.length > 12 ? s.slice(0, 6) + "****" + s.slice(-4) : s;
// turnover gate: every rupee the player has deposited has to go through the
// games before a withdrawal is accepted. the target is the sum of completed
// deposits (state 1) and the progress is cumulative stakes (total_bet), so
// winnings and losses never change the maths:
//   deposited 5000, bet 2000 -> still 3000 to bet
const depositedTotal = async (phone: string) => {
  const { data } = await sb
    .from("g21_deposits")
    .select("amount")
    .eq("phone", phone)
    .eq("state", 1);
  return (data || []).reduce((sum: number, r: any) => sum + Number(r.amount || 0), 0);
};
const betGate = async (phone: string) => Math.floor(await totalBet(phone));
// every rupee the site handed the player for free: welcome credits, gift packs,
// VIP cash, attendance/daily-task prizes, both wheels, referral bonuses,
// claimed coupons and gift codes. This is money nobody deposited, so it has to
// be played through before a withdrawal exactly like a deposit does.
const freeMoneyTotal = async (phone: string) => {
  const sum = (rows: any[] | null) =>
    (rows || []).reduce((s: number, r: any) => s + Number(r.amount || 0), 0);
  const [gifts, wheel, turn, tasks, refs, coupons, codes] = await Promise.all([
    sb.from("g21_gift_claims").select("amount").eq("phone", phone),
    sb.from("g21_wheel_prizes").select("amount").eq("phone", phone),
    sb.from("g21_turntable_prizes").select("amount").eq("phone", phone),
    sb.from("g21_task_claims").select("amount").eq("phone", phone),
    sb.from("g21_referral_bonus").select("amount").eq("referrer", phone),
    sb.from("g21_coupons").select("amount").eq("phone", phone).not("claimed_at", "is", null),
    sb.from("g21_gift_code_claims").select("amount").eq("phone", phone)
  ]);
  return (
    sum(gifts.data as any[]) +
    sum(wheel.data as any[]) +
    sum(turn.data as any[]) +
    sum(tasks.data as any[]) +
    sum(refs.data as any[]) +
    sum(coupons.data as any[]) +
    sum(codes.data as any[])
  );
};
const betGateInfo = async (phone: string) => {
  const [deposited, bonus, bet, { data: u }] = await Promise.all([
    depositedTotal(phone),
    freeMoneyTotal(phone),
    betGate(phone),
    sb.from("g21_users").select("need_bet, need_bet_base").eq("phone", phone).maybeSingle()
  ]);
  // the gate is whichever requirement is bigger, and both count down live as
  // the player bets: the automatic turnover (approved deposits PLUS free money
  // minus total stakes - a new deposit or bonus adds to whatever is still owed)
  // plus an optional operator pin. A pin is captured with the total_bet at the
  // moment it was set (need_bet_base), so "pin 200" means "200 more rupees of
  // betting" and it falls with every bet instead of standing still.
  const auto = Math.max(0, Math.ceil(deposited + bonus - bet));
  const pin = Number((u as any)?.need_bet || 0);
  const base = Number((u as any)?.need_bet_base || 0);
  const pinOwed = pin > 0 ? Math.max(0, Math.ceil(pin - Math.max(0, bet - base))) : 0;
  const owed = Math.max(auto, pinOwed);
  return { deposited, bet, owed, pinned: pin > 0 ? owed : null };
};
const betGateMsg = (owed: number) =>
  "Need to bet ₹" + Math.floor(owed) + " to be able to withdraw";
// the same maths as betGateInfo, for rows that already carry total_bet,
// need_bet and need_bet_base (the panel's user list)
const gateOwedFor = (u: any, deposited: number): number => {
  const bet = Number(u?.total_bet || 0);
  const auto = Math.max(0, Math.ceil(deposited - bet));
  const pin = Number(u?.need_bet || 0);
  const base = Number(u?.need_bet_base || 0);
  const pinOwed = pin > 0 ? Math.max(0, Math.ceil(pin - Math.max(0, bet - base))) : 0;
  return Math.max(auto, pinOwed);
};
// main site's wallet vendor list, order preserved (all zero on this tenant
// except Lottery, which carries the real balance)
const WALLETS = [
  "Lottery", "TB_Chess", "JILI", "MG", "GameBox", "ARGame", "Wickets9", "JDB",
  "EVO_Video", "HeiBao_JILI", "HeiBao_PP", "HeiBao_PG", "HeiBao_SPRIBE",
  "HeiBao_JDB", "BOAN_SPRIBE", "UP", "KoolBet", "INOUT", "BGAMING", "TURBO",
  "KB", "NG", "ARBET", "AG_Video", "PG", "TB", "Card365", "ARLottery", "G9",
  "V8Card", "WM_Video", "SEXY_Video", "CQ9", "SaBa", "IM", "CMD", "ART", "DG"
];
// the main site allows 3 withdrawals a day per channel: 3 by card and 3 by UPI.
// Three requests may also sit unpaid at the same time in each channel (USDT
// included): a player keeps queueing while the desk works through the older
// ones, and a rejection frees a slot the moment it lands.
const WITHDRAW_DAILY_PER_CHANNEL = 3;
const WITHDRAW_MAX_PENDING = 3;
// UPI (2) and its C2C twin (20) are one channel, so their pending queues share
// the same three slots
const withdrawChannelTypes = (type: number) =>
  Number(type) === 3 ? [3] : Number(type) === 2 || Number(type) === 20 ? [2, 20] : [1];
async function todayWithdrawCount(phone: string, type: number) {
  const day = new Date().toISOString().slice(0, 10);
  const { count } = await sb
    .from("g21_withdrawals")
    .select("id", { count: "exact", head: true })
    .eq("phone", phone)
    .in("withdraw_type", withdrawChannelTypes(type))
    .gte("created_at", day + "T00:00:00")
    // a rejected or cancelled request is not a withdrawal: it gives the day's
    // slot back straight away
    .not("state", "in", [2, 5, 6, 7, 10]);
  return count || 0;
}
// how many requests of this channel are still waiting for the desk
async function pendingWithdrawCount(phone: string, type: number) {
  const { count } = await sb
    .from("g21_withdrawals")
    .select("id", { count: "exact", head: true })
    .eq("phone", phone)
    .in("withdraw_type", withdrawChannelTypes(type))
    .eq("state", 0);
  return count || 0;
}
// main site's withdrawal guides, served verbatim (their CDN images hotlinked);
// the only text edit is the minimum amount, which is our tenant's.
// popupType 0: the guide is still behind the "How to withdraw" link, but the
// setup sheet no longer opens by itself when the player enters the section.
const WITHDRAW_BIND_GUIDE = {
  guideId: 1,
  guideType: 1,
  title: "How to Bind Withdrawal Acc (Bank Card)",
  content:
    '<p><img src="https://ossimg.91admin123admin.com/91club/editor/withdrawguide_20261116183100xw4d.png" style="width: 420px"><br>Please follow the steps below to successfully bind your withdrawal account: <br> <br>➡️ Step 1: Go to the Account menu. <br>➡️ Step 2: Select the Withdraw option. <br>➡️ Step 3: Choose Bank Card as your preferred withdrawal method. <br>➡️ Step 4: Click on Add a Bank Account Number. <br>➡️ Step 5: Fill in all the required information accurately and completely: <br>- Select your bank. <br>- Enter the recipient&#39;s full name. <br>- Enter your bank account number. <br>- Provide a valid phone number. <br>- Enter the correct IFSC Code. <br> <br>➡️ Step 6: Click the Save button. <br>➡️ Step 7: Click the Send button to receive a verification code via SMS. Then, enter the OTP sent to your registered phone number. <br>➡️ Step 8: Click Add Confirm to complete the bank account binding process. <br> <br>⚠️ Important Notes: <br>&#128313; Please ensure that all bank details are entered correctly according to your bank passbook or banking application to avoid any issues with withdrawal transactions. <br>&#128313; Make sure your registered phone number is active and able to receive OTP verification codes via SMS. <br>&#128313; One bank account can only be linked to one game account. <br> <br>&#128204; If you encounter any issues while binding your bank account, please provide a screenshot and contact our Customer Service Team for further assistance.</p>',
  popupType: 0
};
const WITHDRAW_GUIDE = {
  guideId: 4,
  guideType: 2,
  title: "How To Withdraw Using Bank Card",
  content:
    '<p><img src="https://ossimg.91admin123admin.com/91club/editor/withdrawguide_20261117103327ulqx.png" style="width: 420px"><span style="font-weight: 400"><br><br></span><span>Please follow the steps below to submit your withdrawal request:</span><span style="font-weight: 400"><br><br></span><span>➡️ Step 1 :</span><span style="font-weight: 400"> Go to the </span><span>Account</span><span style="font-weight: 400"> menu.<br></span><span>➡️ Step 2 :</span><span style="font-weight: 400"> Select the </span><span>&quot;Withdraw&quot;</span><span style="font-weight: 400"> option<br></span><span>➡️ Step 3 :</span><span style="font-weight: 400"> Choose </span><span>&quot;Bank Card&quot;</span><span style="font-weight: 400"> as your withdrawal method.<br></span><span>➡️ Step 4 :</span><span style="font-weight: 400"> Enter the amount you wish to withdraw.<br></span><span>➡️ Step 5 :</span><span style="font-weight: 400"> Tap the </span><span>&quot;Withdraw&quot;</span><span style="font-weight: 400"> button to submit your request.<br></span><span>➡️ Step 6 :</span><span style="font-weight: 400"> Enter your </span><span>Login Password</span><span style="font-weight: 400"> to confirm your withdrawal request.<br><br></span><span>⚠️ Important Notes:<br>&#128313; Please ensure that your wagering requirement reaches 0 prior to submitting a withdrawal.<br>&#128313; Make sure you have successfully linked a valid bank account to your account.<br>&#128313; The minimum withdrawal amount is ₹' +
    WITHDRAW_LIMITS[1].min +
    '.</span><span style="font-weight: 400"><br><br>&#128204; Please double-check all the information before confirming your withdrawal to ensure a smooth transaction. If you encounter any issues with your withdrawal, please contact our Customer Service Team for assistance.</span></p>',
  popupType: 0
};
// the channel menu (main shape: exactly these keys, main's icon hotlinks)
function withdrawChannelList() {
  return WITHDRAW_TYPES.map((t) => ({
    withdrawID: t.withdrawID,
    name: t.withdrawName,
    isAdd: 0,
    withBeforeImgUrl: t.withBeforeImgUrl,
    withAfterImgUrl: t.withAfterImgUrl,
    recommandWithAmount: t.recommandWithAmount,
    withdrawTip: "",
    need100: t.need100 === true
  }));
}
// bound accounts, one row per main site's withdrawalslist item shape
async function withdrawAccountRows(phone: string | null) {
  if (!phone) return [];
  const { data } = await sb
    .from("g21_withdraw_accounts")
    .select("*")
    .eq("phone", phone)
    .order("id", { ascending: false });
  return ((data || []) as any[]).map((a: any) => {
    const p = a.payload || {};
    const isUpi = String(a.kind).toLowerCase().indexOf("upi") >= 0;
    const isUsdt = String(a.kind).toLowerCase().indexOf("usdt") >= 0;
    const raw = String(
      isUsdt
        ? p.usdtaddress || p.usdtAddress || ""
        : p.accountno || p.accountNo || p.upiAccount || p.cardNo || ""
    );
    // a USDT address is shown with its network, the way the reference binds it
    const net = isUsdt ? usdtWithdrawNet(Number(p.bankid || p.bankID || 0)) : null;
    if (isUsdt)
      return {
        bid: a.id,
        bankName: net ? net.net : "USDT",
        beneficiaryName: String(p.usdtRemarkName || p.usdtremarkname || "USDT"),
        usdtRemarkName: String(p.usdtRemarkName || p.usdtremarkname || "USDT"),
        accountNo: maskAddr(raw),
        usdtAddress: raw,
        usdtNet: net ? net.net : "",
        bankCode: net ? net.net.toLowerCase() : "usdt",
        upiName: "",
        upiAccount: "",
        ifsCode: "",
        withType: 3,
        mobileNo: phone.slice(0, 5) + "****",
        bankProvince: "",
        bankCity: "",
        bankAddress: ""
      };
    const isUpiRow = isUpi;
    const rawCard = raw;
    // main masks bank accounts as 6 + **** + last 3
    const masked =
      rawCard.length > 9 ? rawCard.slice(0, 6) + "****" + rawCard.slice(-3) : rawCard;
    const name = p.beneficiaryname || p.beneficiaryName || p.name || p.userName || "";
    // Upi/index.vue binds bankCode (icon + label), upiName and upiAccount on
    // the saved-UPI cards; bank cards keep using bankName/beneficiaryName.
    // The @-handle (mbk, fhn, ...) is not a bank code: the sprite only ships
    // icon-upi, so the card must use the generic "upi" code or it renders a
    // broken icon and the raw handle as the label.
    const bankCode = isUpiRow ? String(p.bankCode || "upi").toLowerCase() : "";
    return {
      bid: a.id,
      bankName: isUpiRow ? "" : bankNameOf(p),
      beneficiaryName: name,
      accountNo: isUpiRow ? rawCard : masked,
      bankCode,
      upiName: isUpiRow ? name : "",
      upiAccount: isUpiRow ? rawCard : "",
      ifsCode: p.ifsccode || p.ifsc || "",
      withType: isUpiRow ? 20 : Number(p.withdrawType || p.type) || 1,
      mobileNo: phone.slice(0, 5) + "****",
      bankProvince: "",
      bankCity: "",
      bankAddress: ""
    };
  });
}
async function withdrawTypes(phone: string | null, withdrawId?: number) {
  const bal = phone ? Number((await getUser(phone)).amount || 0) : 0;
  const gate = phone ? await betGateInfo(phone) : { deposited: 0, bet: 0, owed: 0 };
  const bet = gate.bet;
  // remaining withdrawals per channel for today, and never more than three
  // waiting at once: the instruction block prints the smaller of the two
  const remainingFor = async (t: number) => {
    if (!phone) return WITHDRAW_DAILY_PER_CHANNEL;
    const [used, waiting] = await Promise.all([
      todayWithdrawCount(phone, t),
      pendingWithdrawCount(phone, t)
    ]);
    return Math.max(
      0,
      Math.min(WITHDRAW_DAILY_PER_CHANNEL - used, WITHDRAW_MAX_PENDING - waiting)
    );
  };
  const accounts = await withdrawAccountRows(phone);
  const picked = withdrawId
    ? accounts.filter((a) => Number(a.withType) === Number(withdrawId))
    : accounts;
  const lastCard = picked.find((a) => a.beneficiaryName) || accounts[0];
  const usdtBound = accounts.some((a) => Number(a.withType) === 3 && a.usdtAddress);
  // amountofCode is the turnover still owed: the instruction block prints it as
  // "Need to bet ₹X to be able to withdraw" and the page blocks the submit with
  // "Insufficient turnover" while it is above zero
  const betOwed = gate.owed;
  const lim = withdrawLimitFor(Number(withdrawId) || 1);
  const rule = {
    arbWithdrawRecommand: null,
    amountofCode: betOwed,
    amount: bal,
    realAmount: bal,
    availableAmount: bal,
    withdrawableAmount: bal,
    // turnover gate: the page's own "insufficient" check uses this number, so
    // it stays at the full balance and the server answers with the rule text
    canWithdrawAmount: bal,
    balance: bal,
    keepAmount: bal,
    amountOfCode: betOwed,
    betAmount: bet,
    totalBetAmount: bet,
    depositedAmount: gate.deposited,
    needBetAmount: gate.owed,
    isBetEnough: betOwed <= 0,
    // the instruction block prints this as "In day remaining withdrawal times"
    withdrawCount: WITHDRAW_DAILY_PER_CHANNEL,
    withdrawRemainingCount: await remainingFor(withdrawId ? Number(withdrawId) : 1),
    startTime: "00:00",
    endTime: "23:59",
    fee: 0,
    minPrice: lim.min,
    maxPrice: lim.max,
    minAmount: lim.min,
    maxAmount: lim.max,
    c2cUnitAmount: 1,
    // rupees per USDT: the pay page's USDT field is amount / uRate
    uRate: USDT_WITHDRAW_RATE,
    uGold: 0,
    withMinPrice: 0,
    withMaxPrice: 0,
    withdrawRate: "1",
    tip: "Withdrawals are reviewed and paid within 24 hours"
  };
  return {
    lastBandCarkName: lastCard ? lastCard.beneficiaryName : "",
    withdrawalslist: picked,
    withdrawalsrule: rule,
    arUpiRecommandBankList: null,
    needKycValidIsOpen: false,
    isUsdtBindFull: usdtBound,
    isAllowUserAddUSDT: "1",
    bindGuide: WITHDRAW_BIND_GUIDE,
    withdrawGuide: WITHDRAW_GUIDE
  };
}
async function newWithdrawal(phone: string, body: any) {
  const amount = Math.floor(Number(body?.amount || body?.money || 0));
  // the channel decides the payout band: bank 110, UPI 500, USDT 1030, and
  // the page shows the same floor/ceiling in its hint
  const wtype = Number(body?.type || body?.withdrawType || 1);
  const lim = withdrawLimitFor(wtype);
  if (!(amount > 0)) return { code: 1, msg: "Enter a valid amount", data: null };
  if (amount < lim.min)
    return {
      code: 1,
      msg: (wtype === 3 ? "The minimum USDT withdrawal is " : "The minimum withdrawal is ") + lim.min,
      data: null
    };
  if (amount > lim.max)
    return {
      code: 1,
      msg: (wtype === 3 ? "The maximum USDT withdrawal is " : "The maximum withdrawal is ") + lim.max,
      data: null
    };
  const me = await getUser(phone);
  const bal = Number((me as any)?.amount || 0);
  if (amount > bal) return { code: 1, msg: "Insufficient balance", data: null };
  // 3 a day per channel: card and UPI are counted separately, so exhausting the
  // card limit still leaves the UPI one open
  // a USDT payout has to know where to send it: resolve the bound address by
  // the account id the page submitted (or the only USDT row the player has)
  let usdtAddr = "";
  let usdtNet = "";
  if (wtype === 3) {
    const { data: rows } = await sb
      .from("g21_withdraw_accounts")
      .select("id, kind, payload")
      .eq("phone", phone);
    const usdtRows = ((rows || []) as any[]).filter(
      (r) => String(r.kind).toLowerCase().indexOf("usdt") >= 0
    );
    const pickRow =
      usdtRows.find((r) => Number(r.id) === Number(body?.bid || body?.cardId || 0)) || usdtRows[0];
    const p = (pickRow?.payload || {}) as any;
    usdtAddr = String(p.usdtaddress || p.usdtAddress || "");
    usdtNet = (usdtWithdrawNet(Number(p.bankid || p.bankID || 0)) || { net: "" }).net;
    if (!usdtAddr || !usdtNet)
      return { code: 1, msg: "Please add your USDT address first", data: null };
  }
  // a payout is only payable when the saved account carries what the bank or
  // UPI needs: a card without an IFSC (or a UPI row without an id) can never be
  // paid, so the request is refused here instead of reaching the desk broken
  if (wtype === 1 || wtype === 2 || wtype === 20) {
    const { data: rows } = await sb
      .from("g21_withdraw_accounts")
      .select("id, kind, payload")
      .eq("phone", phone);
    const bid = Number(body?.bid || body?.cardId || body?.account || 0);
    const pool = ((rows || []) as any[]).filter((r) => {
      const t = Number((r.payload || {}).withdrawType || 0);
      if (wtype === 1) return t === 1 || /bank/i.test(String(r.kind || ""));
      return t === 2 || /upi/i.test(String(r.kind || ""));
    });
    const pick: any = pool.find((r) => Number(r.id) === bid) || pool[0];
    if (!pick)
      return {
        code: 1,
        msg: wtype === 1 ? "Add your bank account first" : "Add your UPI ID first",
        data: null
      };
    const pl: any = pick.payload || {};
    if (wtype === 1) {
      const ifsc = String(pl.ifsCode || pl.ifsc || pl.ifsccode || "").toUpperCase().trim();
      const accNo = String(pl.accountno || pl.accountNo || pl.cardNo || "").trim();
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc) || !accNo)
        return {
          code: 1,
          msg: "Add your bank account with its IFSC code first — a payout cannot be sent without it",
          data: null
        };
    } else {
      const upi = String(pl.accountno || pl.accountNo || "").trim();
      if (upi.indexOf("@") < 1)
        return { code: 1, msg: "Add a valid UPI ID first", data: null };
    }
  }
  // three unpaid requests per channel at most: the desk works through the older
  // ones while the player queues the next, and each rejection frees a slot
  if ((await pendingWithdrawCount(phone, wtype)) >= WITHDRAW_MAX_PENDING)
    return {
      code: 1,
      msgCode: 280,
      msg:
        "You already have " + WITHDRAW_MAX_PENDING +
        " withdrawal requests waiting for approval — wait for one to be approved or rejected",
      data: null
    };
  if ((await todayWithdrawCount(phone, wtype)) >= WITHDRAW_DAILY_PER_CHANNEL)
    return {
      code: 1,
      msgCode: 1029,
      msg: "The number of withdrawals has reached the limit today, please come back tomorrow",
      data: null
    };
  // turnover gate: the stakes so far must cover every rupee deposited
  const gate = await betGateInfo(phone);
  if (gate.owed > 0) return { code: 1, msgCode: 1031, msg: betGateMsg(gate.owed), data: null };
  // the sheet asks for the login password before anything leaves the wallet
  const pass = String(body?.pwd ?? body?.password ?? "");
  if (!pass) return { code: 1, msg: "Please enter password", data: null };
  if (!(await verifyLoginPassword(phone, pass)))
    return { code: 1, msg: "Incorrect password", data: null };
  // debit only if the balance still equals what we validated, so two taps cannot
  // both pass the check and overdraw the wallet
  const upd = await sb
    .from("g21_wallets")
    .update({ balance: bal - amount, updated_at: new Date().toISOString() })
    .eq("phone", phone)
    .eq("balance", bal)
    .select("phone");
  if (!upd.data || !upd.data.length)
    return { code: 1, msg: "Balance changed, please try again", data: null };
  // order number in the main site format: WD + yyyyMMddHHmmss + random alnum
  const nowTs = new Date();
  const p2 = (n: number) => String(n).padStart(2, "0");
  const stamp =
    String(nowTs.getFullYear()) + p2(nowTs.getMonth() + 1) + p2(nowTs.getDate()) +
    p2(nowTs.getHours()) + p2(nowTs.getMinutes()) + p2(nowTs.getSeconds());
  const orderNo = "WD" + stamp + Math.random().toString(36).slice(2, 12).toUpperCase();
  // a USDT payout carries the address and the coin amount in the order itself,
  // so the operator can pay it without looking the account up again
  const usdtQty = wtype === 3 ? Math.round((amount / USDT_WITHDRAW_RATE) * 100) / 100 : 0;
  const ins: any = await sb
    .from("g21_withdrawals")
    .insert({
      phone,
      amount,
      withdraw_type: wtype,
      account:
        wtype === 3
          ? usdtAddr
          : String(body?.bid || body?.cardId || body?.account || ""),
      order_no: orderNo,
      state: 0,
      utr: "",
      remark: wtype === 3 ? "USDT-" + usdtNet + " " + usdtQty + " USDT" : ""
    })
    .select("id")
    .single();
  if (ins.error) return { code: 1, msg: "DB: " + ins.error.message, data: null };
  const row = ins.data;
  return env({
    orderNo,
    amount,
    usdtAmount: usdtQty,
    usdtAddress: usdtAddr,
    usdtNet,
    keepAmount: bal - amount,
    balance: bal - amount,
    state: 0
  });
}
async function withdrawPage(phone: string, pageNo: number, pageSize: number, type = -1) {
  // a channel tab asks for its own rows only; the All tab (-1) and the compact
  // list on the withdraw page ask for everything. UPI is type 20 (the old site
  // used 2 for the same channel), bank card 1, USDT 3.
  let q = sb
    .from("g21_withdrawals")
    .select("*", { count: "exact" })
    .eq("phone", phone);
  if (type > 0)
    q = type === 20 ? q.in("withdraw_type", [2, 20]) : q.eq("withdraw_type", type);
  const { data, count } = await q
    .order("id", { ascending: false })
    .range((pageNo - 1) * pageSize, pageNo * pageSize - 1);
  // BANK CARD rows show the saved card details next to them (like the main site)
  let accounts: any[] = [];
  if (phone) {
    const { data: ac } = await sb.from("g21_withdraw_accounts").select("*").eq("phone", phone);
    accounts = (ac || []) as any[];
  }
  const acctFor = (w: any) =>
    accounts.find((a: any) => String(a.id) === String(w.account)) ||
    accounts.find((a: any) => Number((a.payload || {}).withdrawType) === Number(w.withdraw_type));
  const list = ((data || []) as any[]).map((w: any) => {
    const type = Number(w.withdraw_type) || 1;
    const orderNo = w.order_no || "W" + w.id;
    const stateName =
      w.state === 1 || w.state === 4 || w.state === 8
        ? "Completed"
        : w.state === 6
        ? "Cancelled"
        : w.state === 2 || w.state === 5 || w.state === 7 || w.state === 10
        ? "Rejected"
        : "Processing";
    const pl: any = (acctFor(w)?.payload || {}) as any;
    const usdtPart = String(w.remark || "").match(/^USDT-(\S+)\s+([\d.]+)\s+USDT/);
    return {
      id: w.id,
      withdrawID: type,
      type,
      withdrawNumber: orderNo,
      orderNo,
      orderNumber: orderNo,
      withdrawName: type === 2 ? "UPI" : type === 3 ? "USDT" : type === 20 ? "UPI" : "BANK CARD",
      price: String(w.amount),
      amount: Number(w.amount),
      realityAmount: String(w.amount),
      remark: w.remark || "",
      artificialMessage: "",
      state: w.state,
      stateName,
      orderStatus: w.state,
      thirdpartyState: "",
      tranRefId: w.utr || "",
      bankName:
        type === 1
          ? pl.bankname || pl.bankName || bankNameOf(pl) || ""
          : usdtPart
          ? "USDT-" + usdtPart[1]
          : "",
      beneficiaryName: type === 1 ? pl.beneficiaryname || pl.name || pl.userName || "" : "",
      withdrawAccountNo:
        type === 1
          ? pl.accountno || pl.accountNo || pl.cardNo || ""
          : type === 3
          ? String(w.account || "")
          : "",
      usdtAmount: usdtPart ? Number(usdtPart[2]) : 0,
      currency: "INR",
      needKycConnect: false,
      upiAccountInfo: null,
      workOrderIds: "",
      completeTime: w.state === 1 ? fmtTime(new Date(w.created_at)) : null,
      addTime: fmtTime(new Date(w.created_at)),
      createTime: fmtTime(new Date(w.created_at)),
      createdAt: fmtTime(new Date(w.created_at))
    };
  });
  return {
    list,
    pageNo,
    totalPage: Math.max(1, Math.ceil((count || 0) / pageSize)),
    totalCount: count || 0
  };
}
// which section a saved payout account belongs to: 1 bank card, 2 UPI, 3 USDT
function accountKindOf(raw: any): "bank" | "upi" | "usdt" | "" {
  const s = String(raw ?? "").toLowerCase();
  if (s === "1" || s.indexOf("bank") >= 0) return "bank";
  if (s === "2" || s === "20" || s.indexOf("upi") >= 0) return "upi";
  if (s === "3" || s.indexOf("usdt") >= 0) return "usdt";
  return "";
}
const ACCOUNT_KINDS: Record<string, string[]> = {
  bank: ["bank", "setwithdrawalbankcard"],
  upi: ["upi", "setwithdrawalupi"],
  usdt: ["usdt", "setwithdrawalusdt"]
};
const ACCOUNT_LABEL: Record<string, string> = {
  bank: "bank card",
  upi: "UPI",
  usdt: "USDT"
};
// the payout accounts a phone actually owns in one section (USDT splits per
// network, so `net` narrows it to the chain the player is looking at)
async function accountsOf(phone: string, kind: string, net = 0, id = 0) {
  const { data } = await sb
    .from("g21_withdraw_accounts")
    .select("id, kind, payload")
    .eq("phone", phone)
    .in("kind", ACCOUNT_KINDS[kind] || []);
  return ((data || []) as any[]).filter(
    (a) =>
      (!id || Number(a.id) === id) &&
      (!net || Number((a.payload || {}).bankid || (a.payload || {}).bankID || 0) === net)
  );
}
// "Change account": one account per section, and moving to a different one
// needs the mailbox on the account to prove ownership first. The mail carries a
// one-time link; opening it clears the old credentials so a new set can be added.
async function requestAccountChange(phone: string, body: any) {
  const kind = accountKindOf(body?.kind ?? body?.type ?? body?.withdrawType);
  if (!kind) return { code: 1, msg: "Unknown account type", data: null };
  const net = kind === "usdt" ? Number(body?.net || body?.bankid || 0) : 0;
  const accId = Number(body?.id || body?.bid || 0);
  const mine = await accountsOf(phone, kind, accId ? 0 : net, accId);
  if (!mine.length)
    return {
      code: 1,
      msg: "There is no " + ACCOUNT_LABEL[kind] + " account saved yet — add one instead.",
      data: null
    };
  const { data: usr } = await sb
    .from("g21_users")
    .select("email, auth_email")
    .eq("phone", phone)
    .maybeSingle();
  const email = String((usr as any)?.email || (usr as any)?.auth_email || "").trim();
  if (!isEmail(email))
    return {
      code: 1,
      msg: "This account has no email address. Please contact customer service to change your " +
        ACCOUNT_LABEL[kind] + " details.",
      data: null
    };
  // only the newest link stays live: a fresh request kills the previous one
  await sb
    .from("g21_account_changes")
    .delete()
    .eq("phone", phone)
    .eq("kind", kind)
    .is("used_at", null);
  const token = Array.from(crypto.getRandomValues(new Uint8Array(24)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const expires = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  const { error } = await sb
    .from("g21_account_changes")
    .insert({ phone, kind, net, token, expires_at: expires, account_id: accId });
  if (error) return { code: 1, msg: error.message, data: null };
  const link = SITE + "/account-change?t=" + token;
  const label = ACCOUNT_LABEL[kind] + (kind === "usdt" ? " (" + (net === 42 ? "BEP20" : "TRC20") + ")" : "");
  const html =
    '<div style="font-family:Arial,sans-serif;font-size:15px;color:#222;line-height:1.55">' +
    "<p>You asked to change the <b>" + label + "</b> payout account on 21 Clubs.</p>" +
    '<p><a href="' + link + '" style="display:inline-block;padding:12px 22px;background:#e64340;' +
    'color:#fff;text-decoration:none;border-radius:8px;font-weight:700">Confirm the change</a></p>' +
    '<p style="color:#666;font-size:13px">The link works once and expires in 30 minutes. Opening it removes the ' +
    "old details so you can add a different " + label + " account. Only one is allowed at a time.</p>" +
    '<p style="color:#666;font-size:13px">If you did not ask for this, ignore this mail — nothing changes.</p></div>';
  const mailErr = await mailGateway(email, "Confirm your 21 Clubs payout account change", html);
  if (mailErr) return { code: 1, msg: "Could not send the mail: " + mailErr, data: null };
  const [name, domain] = email.split("@");
  const masked = name.slice(0, 2) + "•••" + (domain ? "@" + domain : "");
  return env({ ok: true, kind, sentTo: masked, expiresIn: 1800 });
}
// the mailed link opens /account-change on the site (Supabase forces
// text/plain on function HTML), which calls this public one-time endpoint: it
// clears the old credentials and reports what to add instead
async function accountChangeApi(req: Request): Promise<any> {
  const token = new URL(req.url).searchParams.get("t") || "";
  const fail = (msg: string, reason: string) => ({ code: 1, msg, data: { ok: false, reason } });
  if (!token) return fail("This link is missing its code.", "invalid");
  const { data: row } = await sb
    .from("g21_account_changes")
    .select("id, phone, kind, net, account_id, expires_at, used_at")
    .eq("token", token)
    .maybeSingle();
  if (!row) return fail("This link is not valid. Request a new one from the withdraw page.", "invalid");
  if ((row as any).used_at)
    return fail("This link was already used. Request a new one from the withdraw page.", "used");
  if (new Date((row as any).expires_at).getTime() < Date.now())
    return fail("This link has expired. Request a new one from the withdraw page.", "expired");
  const kind = String((row as any).kind || "");
  const net = Number((row as any).net || 0);
  const accId = Number((row as any).account_id || 0);
  const label = ACCOUNT_LABEL[kind] || "payout";
  const mine = await accountsOf(String((row as any).phone), kind, accId ? 0 : net, accId);
  if (mine.length) {
    if (accId || (kind === "usdt" && net)) {
      // exactly the account (or USDT chain) the player asked about
      await sb
        .from("g21_withdraw_accounts")
        .delete()
        .eq("phone", String((row as any).phone))
        .in("id", mine.map((x) => Number(x.id)));
    } else {
      await sb
        .from("g21_withdraw_accounts")
        .delete()
        .eq("phone", String((row as any).phone))
        .in("kind", ACCOUNT_KINDS[kind] || []);
    }
  }
  await sb
    .from("g21_account_changes")
    .update({ used_at: new Date().toISOString() })
    .eq("id", Number((row as any).id));
  const addPath =
    kind === "upi"
      ? "#/wallet/Withdraw/AddUpi?fromV=Withdraw"
      : kind === "usdt"
        ? "#/wallet/Withdraw/AddUSDT?fromV=Withdraw"
        : "#/wallet/Withdraw/AddBankCard?fromV=Withdraw";
  return env({ ok: true, kind, label, addUrl: SITE + "/" + addPath });
}
async function saveAccount(phone: string, kind: string, payload: any) {
  const p: any = { ...(payload || {}) };
  // which section (Bank / UPI / ...) the account lands in is driven by the
  // channel's withdrawID. The client sends it as `type`; fall back to the
  // endpoint kind so a UPI id can never end up in the Bank section.
  const kindType: Record<string, number> = {
    bank: 1,
    setwithdrawalbankcard: 1,
    upi: 2,
    setwithdrawalupi: 2,
    usdt: 3,
    setwithdrawalusdt: 3,
    cpf: 5,
    setwithdrawalcpf: 5,
    pix: 5,
    setwithdrawalpix: 5
  };
  p.withdrawType = Number(p.type) || Number(p.withdrawType) || kindType[kind] || 1;
  // a USDT address form can only ever be a USDT account: the OTP step also
  // carries a `type`, which must not move the row into the bank section
  if (String(kind).toLowerCase().indexOf("usdt") >= 0) p.withdrawType = 3;
  const type = p.withdrawType;
  if (type === 3) {
    const net = usdtWithdrawNet(Number(p.bankid || p.bankID || 0));
    if (!net) return { code: 1, msg: "Please select the USDT network", data: null };
    const addr = String(p.usdtaddress || p.usdtAddress || "").trim();
    const addrOk =
      net.net === "BEP20"
        ? /^0x[0-9a-fA-F]{40}$/.test(addr)
        : await isTronAddress(addr);
    if (!addrOk)
      return {
        code: 1,
        msg:
          net.net === "BEP20"
            ? "That is not a BEP20 (0x...) address"
            : "That is not a valid TRC20 address",
        data: null
      };
    const alias = String(p.usdtRemarkName || p.usdtremarkname || "").trim() || net.net;
    p.usdtaddress = addr;
    // both spellings are written (and both read) so a row saved by the site,
    // the panel or an older build resolves the same network everywhere
    p.bankid = net.bankID;
    p.bankID = net.bankID;
    p.usdtRemarkName = alias.slice(0, 20);
    // one address per network; saving again replaces it, so a typo is fixable
    const { data: mine } = await sb
      .from("g21_withdraw_accounts")
      .select("id, payload")
      .eq("phone", phone);
    const same = ((mine || []) as any[]).find(
      (a: any) => Number((a.payload || {}).bankid || (a.payload || {}).bankID || 0) === net.bankID
    );
    if (same) {
      // one address per chain: swapping it changes where money lands, so it
      // goes through the same mailed confirmation as the other sections
      return {
        code: 1,
        msg:
          "A " + net.net + " address is already saved. Only one is allowed per network — contact customer care to replace it.",
        data: null
      };
    }
  }
  // a bank card is only saved when it can actually be paid: account number,
  // holder and a real 11-character IFSC. Older builds posted cardNo/name, the
  // current form posts accountno/beneficiaryname, so both shapes are read and
  // stored in one canonical shape the payout desk understands.
  if (type === 1) {
    const accNo = String(p.accountno || p.accountNo || p.cardNo || "").replace(/\s+/g, "");
    const holder = String(p.beneficiaryname || p.beneficiaryName || p.name || p.userName || "")
      .replace(/\s+/g, " ")
      .trim();
    const ifsc = String(p.ifsCode || p.ifsc || p.ifsccode || p.ifscCode || "")
      .replace(/\s+/g, "")
      .toUpperCase();
    if (!/^\d{7,20}$/.test(accNo)) return { code: 1, msg: "Enter a valid bank account number", data: null };
    if (holder.length < 3 || !/^[A-Za-z][A-Za-z0-9 .'-]{2,59}$/.test(holder))
      return { code: 1, msg: "Enter the account holder's name as printed in the passbook", data: null };
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc))
      return { code: 1, msg: "Enter the 11-character IFSC code (for example SBIN0001234)", data: null };
    const bank =
      String(p.bankName || p.bankname || "").trim() ||
      (MAIN_BANKS.find((b) => b.ifsc && ifsc.startsWith(b.ifsc)) || { name: "" }).name;
    if (!bank)
      return { code: 1, msg: "This IFSC does not match a bank — check the code", data: null };
    p.accountno = accNo;
    p.accountNo = accNo;
    p.beneficiaryname = holder;
    p.beneficiaryName = holder;
    p.ifsCode = ifsc;
    p.ifsc = ifsc;
    p.bankName = bank;
  }
  if (type === 2) {
    const upi = String(p.accountno || p.accountNo || "").replace(/\s+/g, "").trim();
    const holder = String(p.beneficiaryname || p.beneficiaryName || p.name || "")
      .replace(/\s+/g, " ")
      .trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,}@[A-Za-z]{2,}$/.test(upi))
      return { code: 1, msg: "Enter a valid UPI ID (for example name@okhdfcbank)", data: null };
    if (holder.length < 2) return { code: 1, msg: "Enter the account holder's name", data: null };
    p.accountno = upi;
    p.accountNo = upi;
    p.beneficiaryname = holder;
    p.beneficiaryName = holder;
  }
  // a user may keep exactly one UPI and one bank account; adding more
  // needs customer-service help, so the add is refused once one exists
  if (type === 1 || type === 2) {
    const { data: rows } = await sb
      .from("g21_withdraw_accounts")
      .select("id, kind")
      .eq("phone", phone);
    const sameType = (((rows as any[]) || []).map((a) => ({
      id: Number(a.id),
      t: kindType[String(a.kind || "").replace(/^setwithdrawal/, "").toLowerCase()] ?? 1
    }))).filter((a) => a.t === type);
    const editId = Number(p.id ?? p.bid ?? p.cardId ?? 0);
    if (editId && sameType.some((a) => a.id === editId)) {
      await sb.from("g21_withdraw_accounts").update({ kind, payload: p }).eq("id", editId).eq("phone", phone);
      return env({ id: editId, bid: editId, cardId: editId, ok: true, ...p });
    }
    if (sameType.length)
      return {
        code: 1,
        msg:
          type === 2
            ? "You already have a UPI account saved. Only one is allowed — contact customer care to replace it."
            : "You already have a bank card saved. Only one is allowed — contact customer care to replace it.",
        data: null
      };
  }
  const { data } = await sb
    .from("g21_withdraw_accounts")
    .insert({ phone, kind, payload: p })
    .select("id")
    .single();
  const id = (data as any)?.id ?? 0;
  return env({ id, bid: id, cardId: id, ok: true, ...p });
}


const SAFE_DAY_RATE = "0.6";
const SAFE_MAX = 50000;
async function safeState(phone: string) {
  const { data: w } = await sb
    .from("g21_wallets")
    .select("balance, safe_amount")
    .eq("phone", phone)
    .maybeSingle();
  const balance = Number((w as any)?.balance ?? 0);
  const safe = Number((w as any)?.safe_amount ?? 0);
  return {
    balance,
    safeAmount: safe,
    safeEarnings: 0,
    willSafeEarnings: 0,
    maxSafeAmount: SAFE_MAX,
    safeTotalAmount: safe,
    shareAmount: 0,
    shareTime: "30",
    dayShareRate: SAFE_DAY_RATE,
    userDayShareRate: SAFE_DAY_RATE,
    safeBoxCodeAmount: 0,
    isOpenNewSetting: "0",
    safeState: "0",
    state: "0",
    safeLogList: [] as any[]
  };
}
async function moveSafe(phone: string, amount: number, dir: "in" | "back") {
  const s = await safeState(phone);
  const amt = amount > 0 ? amount : dir === "in" ? s.balance : s.safeAmount;
  if (amt <= 0) return { code: 1, msg: "Enter a valid amount", data: null };
  if (dir === "in") {
    if (s.balance < amt) return { code: 1, msg: "Insufficient balance", data: null };
    if (s.safeAmount + amt > SAFE_MAX)
      return { code: 1, msg: "Exceeds the safe limit", data: null };
    await sb
      .from("g21_wallets")
      .update({ balance: s.balance - amt, safe_amount: s.safeAmount + amt })
      .eq("phone", phone);
  } else {
    if (s.safeAmount < amt) return { code: 1, msg: "Insufficient safe balance", data: null };
    await sb
      .from("g21_wallets")
      .update({ balance: s.balance + amt, safe_amount: s.safeAmount - amt })
      .eq("phone", phone);
  }
  return env({ amount: amt, ...(await safeState(phone)) });
}
// ---------- first recharge reward ----------
// the main site's seven tiers, ids and sort orders included
const FIRST_RECHARGE_TIERS = [
  { id: 2, rechargeAmount: 400, rewardAmount: 48, order: 119 },
  { id: 3, rechargeAmount: 1000, rewardAmount: 108, order: 118 },
  { id: 4, rechargeAmount: 2000, rewardAmount: 188, order: 117 },
  { id: 5, rechargeAmount: 10000, rewardAmount: 488, order: 113 },
  { id: 6, rechargeAmount: 24000, rewardAmount: 1388, order: 105 },
  { id: 7, rechargeAmount: 120000, rewardAmount: 5888, order: 90 },
  { id: 8, rechargeAmount: 240000, rewardAmount: 8888, order: 80 }
];
async function firstRechargeList(phone: string) {
  const me = await getUser(phone);
  const total = Number((me as any)?.totalRecharge || 0);
  const { data: claims } = await sb
    .from("g21_gift_claims")
    .select("ref")
    .eq("phone", phone)
    .eq("kind", "first-recharge");
  const got = new Set(((claims || []) as any[]).map((c: any) => String(c.ref)));
  // the client only allows one open claim at a time: the first tier it can
  // receive stays claimable, every later one is locked until that is taken
  let open = false;
  return FIRST_RECHARGE_TIERS.map((t) => {
    const claimed = got.has(String(t.id));
    const reached = total >= t.rechargeAmount;
    const canReceive = !claimed && reached && !open;
    if (canReceive) open = true;
    return {
      id: t.id,
      rewardAmount: t.rewardAmount,
      rechargeAmount: t.rechargeAmount,
      order: t.order,
      state: 1,
      createTime: "2023-11-16 16:55:50",
      lastUpdateTime: "2024-05-17 00:01:07",
      canReceive,
      isFinshed: reached
    };
  });
}
async function claimFirstRecharge(phone: string, id: number) {
  // the client sends the tier as {taskId}; older builds used {id}
  const tier = FIRST_RECHARGE_TIERS.find((t) => t.id === id);
  if (!tier) return { code: 1, msg: "Reward not found", data: null };
  const me = await getUser(phone);
  if (Number((me as any)?.totalRecharge || 0) < tier.rechargeAmount)
    return { code: 1, msg: "Recharge requirement not met", data: null };
  const res: any = await sb.rpc("g21_gift_claim", {
    p_phone: phone,
    p_kind: "first-recharge",
    p_ref: String(id),
    p_amount: tier.rewardAmount
  });
  if (!res.data?.ok) return { code: 1, msg: "Already received", data: null };
  return env({ amount: tier.rewardAmount, balance: res.data?.balance });
}
// ---------- newbie gift pack (single package card) ----------
async function newbiePack(phone: string | null) {
  let total = 0;
  let claimed = false;
  if (phone) {
    const me = await getUser(phone);
    total = Number((me as any)?.totalRecharge || 0);
    const { data } = await sb
      .from("g21_gift_claims")
      .select("ref")
      .eq("phone", phone)
      .eq("kind", "newbie-gift")
      .maybeSingle();
    claimed = !!data;
  }
  const status = claimed ? 2 : total > 0 ? 1 : 0;
  return {
    id: 1,
    title: "Newbie Gift Pack",
    description: "Recharge once and collect your newbie gift",
    amount: 30,
    status,
    receivedNumber: claimed ? 1 : 0,
    totalNumber: 1,
    isReceive: claimed ? 1 : 0
  };
}
async function claimNewbie(phone: string) {
  const me = await getUser(phone);
  if (Number((me as any)?.totalRecharge || 0) <= 0)
    return { code: 1, msg: "Recharge once to unlock this gift", data: null };
  const res: any = await sb.rpc("g21_gift_claim", {
    p_phone: phone,
    p_kind: "newbie-gift",
    p_ref: "1",
    p_amount: 30
  });
  if (!res.data?.ok) return { code: 1, msg: "Already received", data: null };
  return env({ amount: 30, balance: res.data?.balance });
}
async function activeSetting(phone: string | null) {
  if (!phone)
    return {
      isTaskState: false,
      isOpenJackpotReward: "0",
      isOpenActivityAward: "0",
      unDayAwardCount: 0,
      unWeeklyAwardCount: 0,
      newbieGiftPackCount: 0,
      isOpenNewbieGiftPack: "0",
      isOpenSignIn: "1",
      isOpenTurnTable: "1",
      isOpenVip: "1"
    };
  const [day, week, pack] = await Promise.all([
    dailyTaskList(phone, "day"),
    dailyTaskList(phone, "week"),
    newbiePack(phone)
  ]);
  return {
    isTaskState: true,
    isOpenJackpotReward: "1",
    // the "Activity Award" entry is hidden from the activity section on
    // request: the client drops the tile (and its red dot) when this is "0"
    isOpenActivityAward: "0",
    // the activity page shows a guide popover while this is false, and its overlay
    // click is disabled, so it never closed. The flag is inverted by the client:
    // "1" here means the guide is done and the popover stays away.
    isFinishUserGuidelines: "1",
    unDayAwardCount: day.filter((t: any) => t.status === 1).length,
    unWeeklyAwardCount: week.filter((t: any) => t.status === 1).length,
    newbieGiftPackCount: pack.status === 1 ? 1 : 0,
    isOpenNewbieGiftPack: "1",
    isOpenSignIn: "1",
    isOpenTurnTable: "1",
    isOpenVip: "1"
  };
}

// ---------- wallet transaction history ----------
const TRANS_NAMES: Record<number, string> = {
  8000: "Bet",
  8002: "Win",
  8004: "Deposit",
  8005: "Withdraw",
  8006: "Cancel withdrawal",
  8007: "Attendance bonus",
  8012: "Sign up bonus",
  8013: "Bonus",
  8014: "First deposit bonus",
  8020: "Invite bonus",
  8029: "VIP level up reward",
  8030: "VIP monthly reward",
  8113: "Newbie gift pack",
  8119: "Spin Wheel Rewards",
  8130: "Invite Wheel Reward",
  8131: "Download Bonus"
};
// a gift/bonus row carries the panel code whose i18n name the app knows
function giftTransCode(kind: string, ref: string): number {
  const k = String(kind || "");
  if (k === "signup") return 8012;
  if (k === "first-deposit" || k === "first-recharge") return 8014;
  if (k === "newbie-gift" || k.indexOf("gift-pack") === 0) return 8113;
  if (k === "signin-tier") return 8007;
  if (k === "vip") return String(ref || "").split(":")[1] === "2" ? 8030 : 8029;
  return 8013;
}
async function transactionPage(phone: string, filter: number, pageNo: number, pageSize: number) {
  const items: any[] = [];
  const rup = (n: number) => Math.round(Number(n) * 100) / 100;
  const push = (code: number, amount: number, at: any, remark = "") => {
    const when = new Date(at);
    if (!at || isNaN(when.getTime())) return;
    const amt = rup(amount);
    items.push({
      type: code,
      typeNameCode: code,
      typeName: TRANS_NAMES[code] || "Transaction",
      typeLable: TRANS_NAMES[code] || "Transaction",
      typeColor: amt < 0 ? "red" : "green",
      transMoneyTypes: amt < 0 ? 2 : 1,
      amount: amt,
      remark,
      addTime: fmtTime(when),
      createTime: fmtTime(when),
      ts: when.getTime() + items.length / 100000
    });
  };
  const orderRef = (o: any) => (o.order_no ? "Order " + o.order_no : "");
  // every money movement: approved deposits, withdrawals (+refunds), bets,
  // wins and each free credit the player collected
  const [deps, wds, ords, sn, tc, rb, wp, tp, gc, me, wal] = await Promise.all([
    sb.from("g21_deposits").select("amount, state, created_at, order_no").eq("phone", phone),
    sb
      .from("g21_withdrawals")
      .select("amount, state, created_at, refunded_at, last_update_time, order_no")
      .eq("phone", phone),
    sb
      .from("g21_orders")
      .select("amount, multiple, win_llose, created_at, settled_at, game_code, issue_number")
      .eq("phone", phone)
      .order("id", { ascending: false })
      .limit(2000),
    sb.from("g21_signins").select("amount, created_at").eq("phone", phone),
    sb.from("g21_task_claims").select("amount, created_at").eq("phone", phone),
    sb
      .from("g21_referral_bonus")
      .select("amount, created_at")
      .or(`referrer.eq.${phone},referred.eq.${phone}`),
    sb.from("g21_wheel_prizes").select("amount, created_at").eq("phone", phone),
    sb.from("g21_turntable_prizes").select("amount, created_at").eq("phone", phone),
    sb.from("g21_gift_claims").select("kind, ref, amount, created_at").eq("phone", phone),
    sb.from("g21_users").select("down_app_reward_at").eq("phone", phone).maybeSingle(),
    sb.from("g21_wallets").select("balance").eq("phone", phone).maybeSingle()
  ]);
  // only an approved deposit ever reached the wallet
  for (const d of (deps.data || []) as any[])
    if (Number(d.state) === 1) push(8004, Number(d.amount), d.created_at, orderRef(d));
  for (const w of (wds.data || []) as any[]) {
    push(8005, -Number(w.amount), w.created_at, orderRef(w));
    // a cancelled/failed order gives the money back (2,5,6,7,10 are refusals)
    const refunded = w.refunded_at ? true : [2, 5, 6, 7, 10].includes(Number(w.state));
    if (refunded)
      push(8006, Number(w.amount), w.refunded_at || w.last_update_time || w.created_at, orderRef(w));
  }
  for (const o of (ords.data || []) as any[]) {
    const game = String(o.game_code || "").replace(/_/g, " ") + (o.issue_number ? " " + o.issue_number : "");
    const stake = Math.round(Number(o.amount) * Number(o.multiple));
    push(8000, -stake, o.created_at, game.trim());
    const won = Number(o.win_llose);
    // win_llose is the profit over the stake; the wallet is credited the whole
    // payout (stake + profit), so the ledger has to show that same payout or the
    // running balance drifts by one stake on every won bet. The payout lands when
    // the round settles, so the row is stamped with that moment: the win then
    // sits above its own bet in the newest-first list instead of on the same
    // second, where the two rows could swap places.
    if (won > 0) push(8002, stake + won, o.settled_at || o.created_at, game.trim());
  }
  for (const r of (sn.data || []) as any[])
    push(8007, Number(r.amount), r.created_at, "Daily check-in");
  for (const r of (tc.data || []) as any[])
    push(8013, Number(r.amount), r.created_at, "Invitation task");
  for (const r of (rb.data || []) as any[])
    push(8020, Number(r.amount), r.created_at, "Friend deposit");
  for (const r of (wp.data || []) as any[])
    push(8130, Number(r.amount), r.created_at, "Invite wheel");
  for (const r of (tp.data || []) as any[])
    push(8119, Number(r.amount), r.created_at, "Spin wheel");
  // signin-tier rows only mark the tier the day's attendance already paid for,
  // the money went into the wallet once with the 8007 attendance credit
  for (const r of (gc.data || []) as any[]) {
    const kind = String(r.kind);
    if (kind === "signin-tier") continue;
    const label =
      kind === "vip"
        ? String(r.ref).split(":")[1] === "2"
          ? "VIP monthly reward"
          : "VIP level reward"
        : kind === "first-deposit"
          ? "First deposit bonus"
          : kind === "first-recharge"
            ? "First recharge bonus"
            : kind === "newbie-gift"
              ? "Newbie gift"
              : kind === "signup"
                ? "Sign up bonus"
                : kind === "daily-task"
                  ? "Daily task"
                  : kind.indexOf("gift-pack") === 0
                    ? "Gift pack"
                    : kind;
    push(giftTransCode(kind, String(r.ref)), Number(r.amount), r.created_at, label);
  }
  const downAt = (me.data as any)?.down_app_reward_at;
  if (downAt) push(8131, DOWN_APP_REWARD, downAt, "App download");
  // balance after each movement: walk the merged history from the newest row
  // backwards, starting at the wallet balance the player sees now
  const byTime = items.slice().sort((a, b) => a.ts - b.ts);
  let running = Number((wal.data as any)?.balance ?? 0);
  for (let i = byTime.length - 1; i >= 0; i--) {
    byTime[i].balance = rup(running);
    running = rup(running - Number(byTime[i].amount));
    byTime[i].balanceBefore = rup(running);
  }
  const list = byTime
    .filter((i) => !filter || filter < 0 || i.type === filter)
    .sort((a, b) => b.ts - a.ts);
  const start = (pageNo - 1) * pageSize;
  return {
    list: list.slice(start, start + pageSize),
    pageNo,
    totalPage: Math.max(1, Math.ceil(list.length / pageSize)),
    totalCount: list.length
  };
}
// ---------- team day report ----------
async function teamDayReport(phone: string, q: any = {}) {
  const me = await getUser(phone);
  const code = me.referralCode || "";
  const lvRaw = q?.lv;
  const lvIn = lvRaw === undefined || lvRaw === null || lvRaw === "" ? -1 : Number(lvRaw);
  const { from, to } = istDayRange(q?.day);
  const dl = await downlineOf(phone, code);
  const entries = Array.from(dl.entries());
  const memberPhones = (lvIn === -1 ? entries : entries.filter((x) => x[1] === lvIn)).map((x) => x[0]);
  let pool: any[] = [];
  if (memberPhones.length) {
    const q1 = await sb
      .from("g21_users")
      .select("phone, nickname, uid, total_bet")
      .in("phone", memberPhones.slice(0, 1000));
    pool = (q1.data || []) as any[];
  }
  const userPick = String(q?.userId ?? "").trim();
  if (userPick) {
    const s = userPick.toLowerCase();
    pool = pool.filter(
      (u: any) =>
        String(u.uid || "") === userPick ||
        String(u.phone) === userPick ||
        String(u.nickname || "").toLowerCase().indexOf(s) !== -1
    );
  }
  const phones = pool.map((u: any) => String(u.phone));
  let deps: any[] = [];
  let ords: any[] = [];
  let bonus: any[] = [];
  const firstSeen = new Map<string, number>();
  if (phones.length) {
    const r1 = await sb
      .from("g21_deposits")
      .select("phone, amount, created_at")
      .in("phone", phones)
      .gte("created_at", from.toISOString())
      .lte("created_at", to.toISOString());
    deps = (r1.data || []) as any[];
    const r2 = await sb
      .from("g21_orders")
      .select("phone, game_code, amount, multiple, created_at")
      .in("phone", phones)
      .gte("created_at", from.toISOString())
      .lte("created_at", to.toISOString());
    ords = (r2.data || []) as any[];
    const r3 = await sb
      .from("g21_referral_bonus")
      .select("referred, amount, created_at")
      .eq("referrer", phone)
      .gte("created_at", from.toISOString())
      .lte("created_at", to.toISOString());
    bonus = (r3.data || []) as any[];
    const rf = await sb
      .from("g21_deposits")
      .select("phone, created_at")
      .in("phone", phones)
      .order("created_at", { ascending: true });
    for (const d of (rf.data || []) as any[]) {
      const k = String(d.phone);
      if (!firstSeen.has(k)) firstSeen.set(k, new Date(d.created_at).getTime());
    }
  }
  const sumBy = (rows: any[]) => rows.reduce((s, r) => s + Number(r.amount), 0);
  const stake = (rows: any[]) => rows.reduce((s, r) => s + Number(r.amount) * Number(r.multiple), 0);
  const bonusByUser = new Map<string, number>();
  for (const b of bonus)
    bonusByUser.set(String(b.referred), (bonusByUser.get(String(b.referred)) || 0) + Number(b.amount));
  const list = pool.map((f: any) => {
    const ph = String(f.phone);
    const mine = deps.filter((d) => String(d.phone) === ph);
    const bets = ords.filter((o) => String(o.phone) === ph);
    const firstAt = firstSeen.get(ph) || 0;
    const isFirstDay = firstAt >= from.getTime() && firstAt <= to.getTime() && mine.length > 0;
    return {
      userId: f.uid || f.phone,
      userID: f.uid || f.phone,
      userName: f.nickname || f.phone,
      searchTime: fmtTime(from),
      lvName: "Lv" + vipLevelFor(Number(f.total_bet || 0)),
      lv: vipLevelFor(Number(f.total_bet || 0)),
      rechargeAmount: sumBy(mine),
      lotteryAmount: stake(bets),
      betAmount: stake(bets),
      betCount: bets.length,
      rebateAmount: bonusByUser.get(ph) || 0,
      rechargeCount: mine.length,
      firstRecharge: isFirstDay ? 1 : 0,
      day: fmtTime(new Date())
    };
  });
  const summary = {
    betCountSum: ords.length,
    betAmountSum: stake(ords),
    firstRecahrgeCount: list.filter((l) => l.firstRecharge).length,
    firstRecahrgeAmountSum: list
      .filter((l) => l.firstRecharge)
      .reduce((s, l) => s + l.rechargeAmount, 0),
    recahrgeCount: list.filter((l) => l.rechargeCount > 0).length,
    recahrgeAmountSum: sumBy(deps),
    rebateAmountSum: bonus.reduce((s, b) => s + Number(b.amount), 0)
  };
  return {
    ...summary,
    // the page sets its totals from res.data.data (or res.data)
    data: summary,
    dataList: summary,
    list,
    totalCount: list.length,
    totalPage: 1,
    pageNo: 1
  };
}

const settleDiag: any[] = [];async function settlePhone(phone: string) {
  // settlement reads a draw, so it must wait for the salt rather than settle a
  // round against the public seed
  if (!DRAW_SALT) return;
  // an override set seconds before the draw must be paid on, so read it fresh
  await loadOverrides(true);
  const { data: pend } = await sb
    .from("g21_orders")
    .select("id, game_code, issue_number, play_type, play_bet, rate, amount, multiple")
    .eq("phone", phone)
    .eq("state", 2);
  if (!pend || !pend.length) return;
  const now = Date.now();
  for (const o of pend) {
    try {
      const code = String(o.game_code);
      // 4D settles on its scheduled draw time, not on an interval
      if (code === "4D") {
        const m4 = /^(\d{4})(\d{2})(\d{2})-(\d)$/.exec(String(o.issue_number));
        if (!m4) continue;
        const date = m4[1] + "-" + m4[2] + "-" + m4[3];
        const type = Number(m4[4]);
        // the date label and the draw times are IST; the server clock is UTC
        const drawAt = Date.parse(date + "T" + (FOURD_TIMES[type - 1] || "23:59:59") + "Z") - 19800000;
        if (now < drawAt) continue;
        // an operator override on this 4D issue wins over the scheduled digits;
        // otherwise auto-lowest (when on) freezes the least-paying coupon
        const issue4 = String(o.issue_number);
        const ov4 = OVERRIDES.get("4D|" + issue4);
        const od4 = ov4 ? customDraw("4D", ov4) : null;
        const ad4 = od4 ? null : await autoLowest4D(issue4);
        const digits = od4 ? od4.digits : ad4 ? ad4.digits : fourDDigits(date, type);
        const betPay = Number(String(o.play_type).replace("4DPay", "")) || 1;
        const rate4 = fourDRate(betPay, String(o.play_bet || ""), digits);
        const stake4 = Number(o.amount) * Number(o.multiple);
        // two decimals; the tax (WinGo family only) is on the win portion:
        // payout = stake + stake*(rate-1)*payoutFee
        const payout4 = rate4 > 0 ? stake4 + Math.round(stake4 * (rate4 - 1) * payoutFee(code) * 100) / 100 : 0;
        const res4: any = await sb.rpc("g21_settle", {
          p_id: o.id,
          p_state: rate4 > 0 ? 1 : 0,
          p_result: digits.join(""),
          // the RPC takes cents: it keeps the signature PostgREST is caching,
          // while the order/wallet columns stay two-decimal
          p_win_llose: Math.round(payout4 * 100) - Math.round(stake4 * 100),
          p_payout: Math.round(payout4 * 100)
        });
        if (res4.error) settleDiag.push({ id: o.id, error: res4.error.message });
        continue;
      }
      const seq = Number(String(o.issue_number).slice(-8));
      if (!Number.isFinite(seq) || seqAt(code, now) < seq + 1) continue;
      // reuse the settlement's fresh override map: an operator change made a
      // moment before the draw still pays the players on the chosen value
      const ovRow = OVERRIDES.get(code + "|" + String(o.issue_number));
      const ovDraw = ovRow ? customDraw(code, ovRow) : null;
      const r = ovDraw ?? (await autoLowestFor(code, seq)) ?? drawFor(code, seq);
      const rate =
        familyOf(code) === "Bingo18"
          ? bingoRate(
              Number(String(o.play_type).replace("Bingo", "")) || 0,
              String(o.play_bet || ""),
              r.digits
            )
          : payoutRate({ playType: o.play_type, playBet: o.play_bet ?? "" }, code, seq, r);
      const stake = Number(o.amount) * Number(o.multiple);
      // the 4% tax is on the winning amount only: a 1 stake won at 2x pays
      // 1.96 (win_llose 0.96, fee 0.04) — the stake is never taxed
      const payout = rate > 0 ? stake + Math.round(stake * (rate - 1) * payoutFee(code) * 100) / 100 : 0;
      const won = rate > 0;
      const res: any = await sb.rpc("g21_settle", {
        p_id: o.id,
        p_state: won ? 1 : 0,
        p_result: String(r.number || r.premium),
        p_win_llose: Math.round(payout * 100) - Math.round(stake * 100),
        p_payout: Math.round(payout * 100)
      });
      if (res.error) {
        console.error("g21_settle failed", o.id, res.error);
        settleDiag.push({ id: o.id, error: res.error.message });
      }
      if (settleDiag.length > 20) settleDiag.shift();
    } catch (e) {
      console.error("settle crashed", o.id, e);
      settleDiag.push({ id: o.id, error: String((e as any)?.message || e) });
    }
  }
}

// ---------------- webapi ----------------
async function webapiMethod(m: string, body: any, phone: string | null): Promise<any> {
  const newSession = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(8)))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  const loginPayload = (ph: string, sess: string) => ({
    token: "g21." + ph + "." + sess,
    // the client sets `Authorization: tokenHeader + token` (no separator), so the
    // header must stay empty for the raw token to arrive intact
    tokenHeader: "",
    refreshToken: "g21r." + ph + "." + sess,
    lotteryLoginUrl: ORIGIN + "/?Token=g21." + ph + "." + sess + "&Skin=red&Lang=en#/",
    parentUserId: 0,
    webSocketUrl: "",
    webSocketChannels: [],
    webSocketTokenExpireAt: 0
  });
  // every login issues a fresh session hex stored on the user row; the previous
  // token stops validating the moment a new login happens. No time-based expiry:
  // a session lives until the next login rotates it (or logout clears storage).
  const loginData = async (ph: string) => {
    const sess = newSession();
    await sb.from("g21_users").update({ session_token: sess }).eq("phone", ph);
    return loginPayload(ph, sess);
  };
  // lottery pages share this host: answer their endpoints before the main switch
  const lot = await inAppLottery(m, body, phone);
  if (lot) return lot;
  switch (m) {
    case "LoginOff":
    case "Logout": {
      // signing out kills the stored session on the server, so the token on this
      // device (or a copy of it) stops validating at once instead of staying
      // usable until the next login rotates it
      if (phone)
        await sb.from("g21_users").update({ session_token: null }).eq("phone", phone);
      return env({ ok: true });
    }
    case "Login": {
      const raw = String(body?.username ?? body?.email ?? body?.number ?? "");
      const pass = String(body?.pwd ?? body?.password ?? "");
      const emailLogin = isEmail(raw) || body?.logintype === "email";
      // code login: the phone or email plus the 6 digits that were sent to it
      const otpCode = String(body?.smsvcode ?? body?.vercode ?? body?.code ?? "").replace(/\D/g, "");
      if (!pass && otpCode) {
        const byEmail = isEmail(raw);
        const target = byEmail ? raw.trim().toLowerCase() : normPhone(raw);
        if (byEmail ? !isEmail(target) : target.length < 8)
          return { code: 1, msg: byEmail ? "Email is invalid" : "Phone number is invalid", data: null };
        const chk = await checkOtp(target, "login", otpCode);
        if (!chk.ok) return { code: 1, msg: chk.msg, data: null };
        let ph = target;
        if (byEmail) {
          const found = await findUserByAuthEmail(target);
          if (!found) return { code: 1, msg: "Account not found, please register", data: null };
          ph = found.phone;
        } else {
          const { data } = await sb.from("g21_users").select("phone").eq("phone", target).maybeSingle();
          if (!data) return { code: 1, msg: "Account not found, please register", data: null };
        }
        if (!(await userActive(ph)))
          return { code: 1, msg: "Unable to login, account deactivated", data: null };
        await sb
          .from("g21_users")
          .update({ last_login_at: new Date().toISOString() })
          .eq("phone", ph);
        return env(await loginData(ph));
      }
      if (!pass) return { code: 1, msg: "Please enter password", data: null };

      let phone = "";
      let authEmail = "";
      let row: any = null;

      if (emailLogin) {
        const em = String(body?.email ?? raw).trim().toLowerCase();
        if (!isEmail(em)) return { code: 1, msg: "Email is invalid", data: null };
        row = await findUserByAuthEmail(em);
        if (!row) return { code: 1, msg: "Account not found", data: null };
        phone = row.phone;
        authEmail = row.auth_email || em;
      } else {
        phone = normPhone(raw);
        if (phone.length < 8) return { code: 1, msg: "Phone number is invalid", data: null };
        const { data } = await sb.from("g21_users").select("*").eq("phone", phone).maybeSingle();
        row = data ?? null;
        // same answer the e-mail tab gives, instead of a misleading "Incorrect
        // password" for a number that never registered
        if (!row) return { code: 1, msg: "Account not found, please register", data: null };
        authEmail = row?.auth_email || phoneEmail(phone);
      }
      if (row && !(await userActive(phone)))
        return { code: 1, msg: "Unable to login, account deactivated", data: null };

      let signed = await signInAuth(authEmail, pass);
      // accounts whose mailbox was never confirmed (every registration before
      // the flag flipped to true) cannot sign in with a password: confirm it
      // once here, then retry the very same credentials
      if (signed.error && row?.auth_user_id) {
        try {
          await sb.auth.admin.updateUserById(String(row.auth_user_id), { email_confirm: true });
          const retry = await signInAuth(authEmail, pass);
          if (!retry.error) signed = retry;
        } catch (e) {}
      }
      if (signed.error && row) {
        // account created before real auth existed: attach a password on first login
        const created = await createAuthUser(authEmail, pass, { phone });
        if (created.user) {
          await ensureUser(phone, {
            auth_email: authEmail,
            auth_user_id: created.user.id,
            email: row.email || ""
          });
          signed = { error: null, user: created.user };
        }
      }
      if (signed.error || !signed.user)
        return { code: 1, msg: "Incorrect password", data: null };
      if (!row) await ensureUser(phone, { auth_email: authEmail, auth_user_id: signed.user.id });
      await sb
        .from("g21_users")
        .update({ last_login_at: new Date().toISOString() })
        .eq("phone", phone);
      // the password just proved itself: keep it for the withdrawal sheet
      await rememberPassword(phone, pass);
      return env(await loginData(phone));
    }
    case "RegisterState":
      return env({
        // the register screen reads these exact names; the form is phone +
        // password only (the e-mail tab stays closed and the slide captcha off)
        registerState: "1",
        isRegisterState: "1",
        registerStateMsg: "",
        registerMobileState: "1",
        registerEmailState: "0",
        registerSMSState: "0",
        SMSstate: "0",
        isOpenRegisterSMS: "0",
        isOpenRegisterEmail: "0",
        isOpenRegisterCaptcha: "0",
        isInvitecode: "0",
        // the store maps these two from the response and the reset page renders its
        // phone and e-mail tabs only when they are "1"
        isOpenForgetPasswordSMS: "0",
        isOpenForgetPasswordEmail: "1",
        isOpenForgetPasswordSMSState: "0",
        isOpenForgetPasswordEmailState: "1",
        isOpenCaptcha: "0",
        isOpenRegisterPhoneFirstZeroSwitch: "0",
        registerPrivacyChecked: "1",
        otp: otpChannels()
      });
    case "Register": {
      const raw = String(body?.username ?? body?.number ?? "");
      const pass = String(body?.pwd ?? body?.password ?? "");
      const emailIn = String(body?.email ?? "").trim().toLowerCase();
      const invite = String(body?.invitecode ?? body?.referral ?? "").trim();
      if (pass.length < 6)
        return { code: 1, msg: "Password must be at least 6 characters", data: null };
      let phone = "";
      let authEmail = "";
      // an e-mail username is still accepted, but the app form is phone-first
      const emailOnly = isEmail(raw);
      if (emailOnly) {
        // new accounts need a real mobile number and an e-mail: no more
        // e-mail-only "u…" accounts (existing ones keep signing in normally)
        return { code: 1, msg: "Please register with a mobile number and e-mail address", data: null };
      }
      {
        phone = normPhone(raw || body?.number);
        if (phone.length < 8) return { code: 1, msg: "Phone number is invalid", data: null };
        // the app form no longer collects an e-mail: the account gets the
        // synthetic per-phone mailbox (unique by construction, it only backs
        // the GoTrue row). A typed e-mail from an older client is still kept.
        authEmail = isEmail(emailIn) ? emailIn : phoneEmail(phone);
      }
      // no OTP, no codes: the account is created immediately and a verification
      // link is mailed; the player signs in by opening that link
      // one account per phone number and per mailbox. The refusal names the
      // field the player typed, so a taken number says "number" and a taken
      // mailbox says "email" instead of one vague "account exists".
      const { data: samePhone } = await sb
        .from("g21_users")
        .select("phone")
        .eq("phone", phone)
        .maybeSingle();
      if (samePhone) return { code: 1, msg: "Number already exist", data: null };
      // only a real typed e-mail can collide with another account; the
      // synthetic one is unique per phone (the phone check just passed)
      if (isEmail(emailIn)) {
        const { data: sameAuthEmail } = await sb
          .from("g21_users")
          .select("phone")
          .ilike("auth_email", authEmail)
          .maybeSingle();
        if (sameAuthEmail) return { code: 1, msg: "Email already exist", data: null };
        // older rows (and Google sign-ups) may only carry the public email column
        const { data: sameEmail } = await sb
          .from("g21_users")
          .select("phone")
          .ilike("email", authEmail)
          .maybeSingle();
        if (sameEmail) return { code: 1, msg: "Email already exist", data: null };
      }
      // validate the code before the auth user is made, otherwise a mistyped
      // code burned that mailbox: the retry answered "account already exists"
      let referredBy = "";
      if (invite) {
        const { data: ref } = await sb
          .from("g21_users")
          .select("phone")
          .eq("referral_code", invite)
          .maybeSingle();
        referredBy = ref?.phone || "";
        // the field is optional, but a typed code has to be a real one
        if (!referredBy)
          return { code: 1, msg: "That referral code does not exist, check it or leave it blank", data: null };
      }
      const created = await createAuthUser(authEmail, pass, { phone, invite });
      if (created.error) {
        // the auth mailbox is unique at the Supabase level too: an address that
        // already owns an auth user but not a player row still gets the mail copy
        if (/already/i.test(created.error))
          return { code: 1, msg: "Email already exist", data: null };
        return { code: 1, msg: created.error, data: null };
      }
      await ensureUser(phone, {
        email: authEmail,
        auth_email: authEmail,
        auth_user_id: created.user.id,
        referred_by: referredBy || null,
        nickname: "Player" + phone.slice(-4)
      });
      // the sheet later re-checks this same password: remember it now
      await rememberPassword(phone, pass);
      // welcome credit: shows up as "Sign up bonus" in the transaction history
      // (g21_gift_claim keeps it once per phone). The amount is read from
      // g21_admin_settings.signup_bonus, so it can be changed with SQL alone;
      // SIGNUP_BONUS is only the fallback when that row is missing.
      await sb.rpc("g21_gift_claim", {
        p_phone: phone,
        p_kind: "signup",
        p_ref: "1",
        p_amount: await settingNumber("signup_bonus", SIGNUP_BONUS)
      });
      // keep the link on the account even if the row already existed, but never
      // replace a link another code already set: one referral per account, ever
      if (referredBy)
        await sb
          .from("g21_users")
          .update({ referred_by: referredBy })
          .eq("phone", phone)
          .is("referred_by", null);
      // the account works immediately: no verification link, no waiting screen.
      // The mailbox is still required (forgot-password mail uses it) and the
      // auth user was created confirmed above.
      await sb
        .from("g21_users")
        .update({ email_verified: true, email_verify_token: null, email_verify_at: null })
        .eq("phone", phone);
      return env({ ...(await loginData(phone)), regReceivedRechargeCoupons: [] });
    }
    case "VerifyEmail": {
      const tok = String(body?.token ?? body?.code ?? "").trim();
      if (!tok || tok.length < 16)
        return { code: 1, msg: "Invalid verification link", data: null };
      const { data: rows } = await sb
        .from("g21_users")
        .select("phone, email_verify_at")
        .eq("email_verify_token", tok)
        .limit(1);
      const u = (rows || [])[0];
      if (!u)
        return { code: 1, msg: "This verification link is invalid or has expired", data: null };
      if (u.email_verify_at && Date.now() - new Date(u.email_verify_at).getTime() > 24 * 3600e3) {
        await sb.from("g21_users").update({ email_verify_token: null }).eq("phone", u.phone);
        return { code: 1, msg: "This verification link has expired, please register again", data: null };
      }
      await sb
        .from("g21_users")
        .update({
          email_verified: true,
          email_verify_token: null,
          last_login_at: new Date().toISOString()
        })
        .eq("phone", u.phone);
      // the mailbox is proven now, so Supabase Auth must accept it as well:
      // without this the player signs in through the link but every later
      // password login is refused with "Invalid login credentials"
      {
        const { data: vrow } = await sb
          .from("g21_users")
          .select("auth_user_id")
          .eq("phone", u.phone)
          .maybeSingle();
        const vid = String(vrow?.auth_user_id || "");
        if (vid) {
          try {
            await sb.auth.admin.updateUserById(vid, { email_confirm: true });
          } catch (e) {}
        }
      }
      // the referral code was written when the account was created; nothing is
      // read back from the auth metadata here, because a player can edit that
      // metadata and would otherwise attach a code long after sign-up
      return env({ ...(await loginData(String(u.phone))), verified: true });
    }
    case "GetCommissionDetails": {
      if (!phone)
        return env({
          settlementTime: "",
          totalBetP: 0,
          children_LotteryAmount_Users: 0,
          children_LotteryAmount: 0,
          rebateAmount_Last: 0,
          rebateWhereItems: []
        });
      const me = await getUser(phone);
      const { from, to } = istDayRange(body?.date);
      const dl = await downlineOf(phone, me.referralCode || "");
      const phones = Array.from(dl.keys());
      let ords: any[] = [];
      if (phones.length) {
        const q = await sb
          .from("g21_orders")
          .select("game_code, amount, multiple")
          .in("phone", phones)
          .gte("created_at", from.toISOString())
          .lte("created_at", to.toISOString());
        ords = (q.data || []) as any[];
      }
      const agg = new Map<number, number>();
      for (const o of ords) {
        const ct = COMMISSION_TYPES.find((x) => x.cat === gameCategoryOf(o.game_code));
        if (!ct) continue;
        agg.set(ct.type, (agg.get(ct.type) || 0) + Number(o.amount) * Number(o.multiple));
      }
      const myLv = vipLevelFor(Number(me.totalBet || 0));
      const rate = rebateTableSorted().find((x) => x.id === myLv) || rebateTableSorted()[0];
      let totalBet = 0;
      let totalRebate = 0;
      let users = 0;
      const rebateWhereItems = COMMISSION_TYPES.map((ct) => {
        const bet = agg.get(ct.type) || 0;
        const r = Number(rate[ct.field]) || 0;
        const rebate = Math.round(bet * r * 100) / 100;
        totalBet += bet;
        totalRebate += rebate;
        if (bet > 0) users += 1;
        return {
          type: ct.type,
          rebateLevel: myLv,
          children_LotteryAmount_Users: bet > 0 ? 1 : 0,
          children_LotteryAmount: bet,
          rebateAmount: rebate,
          rebateWhereItemDetails: [
            {
              levelId: myLv,
              children_LotteryAmount: bet,
              rebateRate: Math.round(r * 10000) / 100,
              rebateAmount: rebate
            }
          ]
        };
      });
      return env({
        settlementTime: fmtTime(to),
        totalBetP: totalBet,
        children_LotteryAmount_Users: users,
        children_LotteryAmount: totalBet,
        rebateAmount_Last: Math.round(totalRebate * 100) / 100,
        rebateWhereItems
      });
    }
    case "PromotionTutorial": {
      // the rebate-ratio page's five tables: lottery, slots, live, sports, chess.
      // The main site prints one card per partner level (L0-L10) and, inside it,
      // the percentage paid on each downline tier (1-6) - reproduced verbatim.
      return env({
        rebateratelist: rebateRatioTable(1),
        dianzilist: rebateRatioTable(2),
        shixunlist: rebateRatioTable(3),
        tiyulist: rebateRatioTable(4),
        chesslist: rebateRatioTable(6)
      });
    }
    case "GetCustomerServiceTypelist":
      return env([
        { typeID: 1, typeName: "Live Chat" },
        { typeID: 2, typeName: "Email Support" },
        { typeID: 3, typeName: "Telegram" }
      ]);
    case "GetCustomerServiceList": {
      const tid = Number(body?.itemId ?? body?.typeId ?? 1);
      const st = await getStatic("GetSelfCustomerServiceLink");
      const url = (st && st.data) || "https://21clubs.site/support?from=app";
      return env([{ typeID: tid, typeName: "Customer Service", url }]);
    }
    case "GetAgentServiceTypeList":
      return env([{ typeID: 1, typeName: "Agent Service" }]);
    case "GetAgentServiceList": {
      const st = await getStatic("GetSelfCustomerServiceLink");
      const url = (st && st.data) || "https://21clubs.site/support?from=app";
      return env([{ typeID: 1, typeName: "Agent Service", url }]);
    }
    case "GetCustomerServiceGroup":
      return env({ status: 0 });
    // ---- Google / email auth helpers used by the injected auth UI ----
    case "GetAuthConfig":
      return env({ google: true, supabaseUrl: SUPABASE_URL, site: SITE });
    case "GoogleLogin": {
      const at = String(body?.accessToken ?? "");
      if (!at) return { code: 1, msg: "missing google token", data: null };
      const { data: ud, error } = await sb.auth.getUser(at);
      if (error || !ud?.user) return { code: 1, msg: "google session invalid", data: null };
      const em = String(ud.user.email || "").trim().toLowerCase();
      if (!em) return { code: 1, msg: "google account has no email", data: null };
      const row = await findUserByAuthEmail(em) || (await findUserByAuthId(ud.user.id));
      if (row) {
        await sb
          .from("g21_users")
          .update({ last_login_at: new Date().toISOString() })
          .eq("phone", row.phone);
        return env(await loginData(row.phone));
      }
      return env({ needsPhone: true, email: em, authUserId: ud.user.id });
    }
    case "GoogleComplete": {
      const at = String(body?.accessToken ?? "");
      const phone = normPhone(body?.number ?? "");
      const invite = String(body?.referral ?? body?.invitecode ?? "").trim();
      if (!at) return { code: 1, msg: "missing google token", data: null };
      if (phone.length < 8) return { code: 1, msg: "Phone number is invalid", data: null };
      const { data: ud } = await sb.auth.getUser(at);
      if (!ud?.user) return { code: 1, msg: "google session invalid", data: null };
      const em = String(ud.user.email || "").trim().toLowerCase();
      const byEmail = await findUserByAuthEmail(em);
      if (byEmail) return env(await loginData(byEmail.phone));
      const { data: byPhone } = await sb
        .from("g21_users")
        .select("phone")
        .eq("phone", phone)
        .maybeSingle();
      // an existing account keeps its number and its referral link: a Google
      // sign-up can never adopt somebody else's row
      if (byPhone) return { code: 1, msg: "Number already exist", data: null };
      let referredBy = "";
      if (invite) {
        const { data: ref } = await sb
          .from("g21_users")
          .select("phone")
          .eq("referral_code", invite)
          .maybeSingle();
        referredBy = ref?.phone || "";
      }
      await ensureUser(phone, {
        email: em,
        auth_email: em,
        auth_user_id: ud.user.id,
        is_google: true,
        referred_by: referredBy || null,
        nickname: "Player" + phone.slice(-4)
      });
      return env(await loginData(phone));
    }
    case "ForgetPassword": {
      // the reset screen posts a phone number (sms) or an email and expects a 6-digit
      // code back; the code is checked again by ResetPassword together with the new one
      const rawId = String(body?.email ?? body?.username ?? body?.number ?? body?.phone ?? "").trim();
      const byPhone = !isEmail(rawId);
      if (!rawId) return { code: 1, msg: "Enter your phone number or email", data: null };
      if (byPhone) {
        const ph = normPhone(rawId);
        if (ph.length < 8) return { code: 1, msg: "Phone number is invalid", data: null };
        const { data: row } = await sb.from("g21_users").select("phone").eq("phone", ph).maybeSingle();
        if (!row) return { code: 1, msg: "Account not found", data: null };
        return issueOtp("sms", ph, "reset");
      }
      const em = rawId.toLowerCase();
      const row = await findUserByAuthEmail(em);
      if (!row) return { code: 1, msg: "Account not found", data: null };
      // a reset link, not a code: the mail opens the reset page where the
      // player types the new password
      const resetTok = Array.from(crypto.getRandomValues(new Uint8Array(24)))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      await sb
        .from("g21_users")
        .update({ password_reset_token: resetTok, password_reset_at: new Date().toISOString() })
        .eq("phone", row.phone);
      const link = SITE + "/reset-password.html#token=" + resetTok;
      const err = await sendResetMail(em, link);
      if (err) return { code: 1, msg: "Could not send the reset link: " + err, data: null };
      return env({ resetLinkSent: true, email: em });
    }
    case "ResetPassword": {
      const at = String(body?.accessToken ?? "");
      const pass = String(body?.password ?? body?.pwd ?? body?.newPwd ?? "");
      if (pass.length < 6)
        return { code: 1, msg: "Password must be at least 6 characters", data: null };
      if (at) {
        const { data: ud, error } = await sb.auth.getUser(at);
        if (error || !ud?.user) return { code: 1, msg: "recovery link expired", data: null };
        const upd = await sb.auth.admin.updateUserById(ud.user.id, { password: pass, email_confirm: true });
        if (upd.error) return { code: 1, msg: upd.error.message, data: null };
        const row = await findUserByAuthEmail(String(ud.user.email || ""));
        if (row?.phone) await rememberPassword(row.phone, pass);
        return env({ phone: row?.phone ?? "", reset: true });
      }
      // reset from the mailed link: the token travels in the page url
      const resetTok = String(body?.resetToken ?? body?.token ?? "").trim();
      if (resetTok) {
        const { data: rowsR } = await sb
          .from("g21_users")
          .select("phone, password_reset_at")
          .eq("password_reset_token", resetTok)
          .limit(1);
        const ru = (rowsR || [])[0];
        if (!ru)
          return { code: 1, msg: "This reset link is invalid or has expired", data: null };
        if (
          ru.password_reset_at &&
          Date.now() - new Date(ru.password_reset_at).getTime() > 2 * 3600e3
        ) {
          await sb
            .from("g21_users")
            .update({ password_reset_token: null })
            .eq("phone", ru.phone);
          return { code: 1, msg: "This reset link has expired, request a new one", data: null };
        }
        const done2 = await finishPasswordReset(ru.phone, pass);
        if (done2.code !== 0) return done2;
        await sb
          .from("g21_users")
          .update({ password_reset_token: null, password_reset_at: null })
          .eq("phone", ru.phone);
        return done2;
      }
      // forgotten password: the phone or email plus the code ForgetPassword sent
      const resetCode = String(body?.smsvcode ?? body?.vercode ?? body?.code ?? "").replace(/\D/g, "");
      const resetWho = String(body?.username ?? body?.number ?? body?.phone ?? body?.email ?? "").trim();
      if (resetCode && resetWho) {
        const byPhone = !isEmail(resetWho);
        const target = byPhone ? normPhone(resetWho) : resetWho.toLowerCase();
        const chk = await checkOtp(target, "reset", resetCode);
        if (!chk.ok) return { code: 1, msg: chk.msg, data: null };
        let ph = target;
        if (!byPhone) {
          const found = await findUserByAuthEmail(target);
          if (!found) return { code: 1, msg: "Account not found", data: null };
          ph = found.phone;
        }
        const { data: meRow2 } = await sb
          .from("g21_users")
          .select("auth_email, auth_user_id, email")
          .eq("phone", ph)
          .maybeSingle();
        const em2 = String((meRow2 as any)?.auth_email || phoneEmail(ph));
        let uid2 = String((meRow2 as any)?.auth_user_id || "");
        if (!uid2) {
          // an account created before the auth user existed: reuse the mailbox already
          // registered in Supabase, otherwise make one
          const list: any = await sb.auth.admin.listUsers({ page: 1, perPage: 1000 });
          const foundUser = ((list?.data?.users || []) as any[]).find(
            (u) => String(u.email || "").toLowerCase() === em2.toLowerCase()
          );
          if (foundUser) {
            uid2 = foundUser.id;
            await ensureUser(ph, { auth_email: em2, auth_user_id: uid2 });
          } else {
            const created = await createAuthUser(em2, pass, { phone: ph });
            if (!created.user)
              return { code: 1, msg: created.error || "Could not set password", data: null };
            uid2 = created.user.id;
            await ensureUser(ph, { auth_email: em2, auth_user_id: uid2 });
          }
        }
        const upd2 = await sb.auth.admin.updateUserById(uid2, { password: pass, email_confirm: true });
        if (upd2.error) return { code: 1, msg: upd2.error.message, data: null };
        await rememberPassword(ph, pass);
        return env({ phone: ph, reset: true });
      }
      // signed-in user setting a login password: the page posts only the new one
      if (!phone) return { code: 1, msg: "missing recovery token", data: null };
      const row: any = await getUser(phone);
      const authEmail = String(row?.auth_email || phoneEmail(phone));
      let uid = String(row?.auth_user_id || "");
      if (!uid) {
        const created = await createAuthUser(authEmail, pass, { phone });
        if (created.user) {
          uid = created.user.id;
          await ensureUser(phone, { auth_email: authEmail, auth_user_id: uid });
        } else {
          const list: any = await sb.auth.admin.listUsers({ page: 1, perPage: 1000 });
          const found = ((list?.data?.users || []) as any[]).find(
            (u) => String(u.email || "").toLowerCase() === authEmail.toLowerCase()
          );
          if (!found) return { code: 1, msg: created.error || "Could not set password", data: null };
          uid = found.id;
          await ensureUser(phone, { auth_email: authEmail, auth_user_id: uid });
        }
      }
      const upd = await sb.auth.admin.updateUserById(uid, { password: pass, email_confirm: true });
      if (upd.error) return { code: 1, msg: upd.error.message, data: null };
      await rememberPassword(phone, pass);
      return env({ phone, reset: true });
    }
    : {
      if case "GetUserInfo"(!phone) return { code: 4, msg: "token expired", data: null };
      const u: any = await getUser(phone);
      const { count: couponCount } = await sb
        .from("g21_coupons")
        .select("id", { count: "exact", head: true })
        .eq("phone", phone)
        .is("claimed_at", null);
      const { count: depCount } = await sb
        .from("g21_deposits")
        .select("id", { count: "exact", head: true })
        .eq("phone", phone);
      // main-site union: our account fields first, then every key main's
      // GetUserInfo carries (the SPA checks many of these before enabling UI)
      return env({
        regType: 1,
        bindReward: 0,
        isGoogle: "0",
        isBindGoogle: 0,
        ...u,
        totalAmount: u.amount,
        userId: 888888 + (hashStr(phone) % 100000),
        userName: "91" + phone,
        startTime: null,
        endTime: null,
        fee: 0,
        unRead: 0,
        facebookAppID: null,
        googleAppID: null,
        twitterAppID: null,
        keyCode: null,
        message: null,
        isWithdraw: null,
        uGold: 0,
        googleVerify: 0,
        isvalidator: 0,
        isRePwd: "1",
        integral: 0,
        isOpenPointMall: "0",
        isOpenAmountOfCode: "1",
        isOpenOfficialRechargeInputDialog: "1",
        isAllowUserAddUSDT: "1",
        isShowWalletTotalCT: "1",
        isShowRechargeBankList: "1",
        isPopupCommissionSwitch: "1",
        uRate: USDT_INR_RATE, // ₹ per USDT (main site's 103) for the number-pay converter
        trxRate: 0,
        groupDataShowAuth: [11, 12, 15, 16, 17, 18, 19, 20].map((id) => ({
          id,
          isShow: id !== 19
        })),
        verifyMethods: { mobile: phone, email: u.email || "", google: "0" },
        userGroupAuth: ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"],
        isOpenChampion: "0",
        isAllowWithdraw: 1,
        userRechargeTimes: depCount || 0,
        allowNoRechargeGame: "0",
        isPartnerReward: "0",
        // true: the home gate (ie()) stays bypassed so a game tap reaches
        // GetGameUrl; zero-deposit accounts are answered there with 1003,
        // which the client renders as the "Error: 1003" recharge toast
        canDirectToGame: true,
        isOpenNewSafe: "0",
        useLanguage: "en",
        channelAmountofCode: 1,
        unUsedRechargeCouponCount: couponCount || 0
      });
    }
    case "EditNickName": {
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const nick = String(body?.nickName ?? body?.nickname ?? body?.nikeName ?? "").trim();
      if (nick.length < 2) return env({ ok: false });
      await sb.from("g21_users").update({ nickname: nick.slice(0, 24) }).eq("phone", phone);
      return env({ nickName: nick.slice(0, 24) });
    }
    case "EditUserPhoto": {
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const photo = String(body?.userPhoto ?? body?.photo ?? "").trim();
      if (!photo) return env({ ok: false });
      await sb.from("g21_users").update({ user_photo: photo }).eq("phone", phone);
      return env({ userPhoto: photo });
    }
    case "GetHomeSettings": {
      const st = await getStatic("GetHomeSettings");
      if (!st?.data) return st ?? env({});
      const base = JSON.parse(JSON.stringify(st));
      if (phone) {
        const { data: row } = await sb
          .from("g21_users")
          .select("down_app_reward_at")
          .eq("phone", phone)
          .maybeSingle();
        // once the ₹28 has been paid the install button drops its offer and is a
        // plain "Add to Desktop" entry, exactly like the live site does
        if (row?.down_app_reward_at) {
          base.data.downAppBonusAmount = 0;
          base.data.isShowDownAppBonusAmountSwitch = false;
        }
      }
      return base;
    }
    case "GetLoadedSetting": {
      // per-player part of the settings: whether the ₹28 install reward is still
      // waiting, and the activity badges that light up on the bottom bar
      const st = await getStatic("GetLoadedSetting");
      const base = st?.data ? JSON.parse(JSON.stringify(st)) : env({});
      const d = (base.data = base.data || {});
      let downApp = 0;
      let unclaimedCoupons = 0;
      let spins = 0;
      let rewards = { todayRewards: 0, totalRewards: 0 };
      let claimable: any = { tasks: [], vipReady: [], spins: 0, signedToday: false, firstReady: false, packs: [] };
      if (phone) {
        const { data: row } = await sb
          .from("g21_users")
          .select("down_app_installed_at, down_app_reward_at, referral_code")
          .eq("phone", phone)
          .maybeSingle();
        // the ₹28 is only offered once the site is really on their home screen
        if (row?.down_app_installed_at && !row?.down_app_reward_at) downApp = DOWN_APP_REWARD;
        const { count } = await sb
          .from("g21_coupons")
          .select("id", { count: "exact", head: true })
          .eq("phone", phone)
          .is("claimed_at", null);
        unclaimedCoupons = count || 0;
        spins = Number((await wheelRow(phone)).spins) || 0;
        rewards = await rewardSummary(phone);
        claimable = await claimableSummary(phone, row?.referral_code || "");
      }
      d.todayRewards = rewards.todayRewards;
      d.totalRewards = rewards.totalRewards;
      d.downAppRewardBonusAmount = downApp;
      d.activityRedDot = {
        totalCount:
          unclaimedCoupons +
          spins +
          claimable.spins +
          claimable.tasks.length +
          claimable.vipReady.length +
          (claimable.attendanceReady ? 1 : 0),
        firstGiftCount: claimable.firstReady ? 1 : 0,
        invitedWheelCount: spins + claimable.spins,
        superJackpotCount: 0,
        activityAwardCount: claimable.tasks.length,
        bettingRebateCount: 0,
        newbieGiftPackCount: claimable.packs.length,
        attendanceBonusCount: claimable.attendanceReady ? 1 : 0,
        invitationBonusCount: claimable.tasks.length
      };
      d.isTaskState = "1";
      // "0" hides the activity-award tile from the activity section grid
      d.isOpenActivityAward = "0";
      d.newMemberGiftPackageSwitch = "1";
      return base;
    }
    case "GetActivityDetails": {
      // the "Activity details" page asks for one banner by id and renders its
      // cover, title and body HTML. Served from the same table the activity
      // list uses, so the card and its page can never disagree.
      const bid = Number(body?.bannerId ?? body?.bannerID ?? body?.id ?? 0);
      const st = await getStatic("GetActivityList");
      const list: any[] = ((st?.data?.list || []) as any[]);
      const item = list.find((b) => Number(b.bannerID) === bid) || null;
      if (!item) return env(null);
      // 73 is "Betting Rebate": its body is the rebate table the same numbers
      // the /promotion/RebateRatio page prints, so the two always match.
      // Lottery is the only category this platform runs, so it is the only
      // column the table carries.
      let html = String(item.contents || "");
      if (bid === 73 && !html) {
        const pct = (v: number) => (Math.round(v * 10000) / 100).toFixed(2) + "%";
        const vals = rebateRatioTable(1).map((r) => Number(r.rebateLevels[0].amount));
        html =
          '<div style="padding:4px 2px;font-size:14px;line-height:1.7;color:#333">' +
          "<p><b>Betting rebate</b> is paid on the stake of every settled bet, once a day. " +
          "The rate depends on your partner level and on the tier of the player below you:</p>" +
          '<table style="width:100%;border-collapse:collapse;margin-top:8px">' +
          '<tr style="background:#f6f7f9"><th style="padding:6px;text-align:left">Level</th>' +
          '<th style="padding:6px;text-align:right">Lottery</th></tr>' +
          vals
            .map(
              (v, i) =>
                "<tr><td style='padding:6px;border-top:1px solid #eee'>L" + i + "</td>" +
                "<td style='padding:6px;text-align:right;border-top:1px solid #eee'>" +
                pct(v) + "</td></tr>"
            )
            .join("") +
          "</table>" +
          '<p style="margin-top:10px">The figures above are the first tier (direct invitee); ' +
          "each tier below it pays its own rate on the same page. " +
          "Rebate is credited to the main wallet. Bets that are void or refunded do not count.</p></div>";
      }
      return env({
        bannerID: bid,
        title: item.bannerTitle || "",
        coverUrl: item.bannerUrl || "",
        img: html,
        contents: item.contents || "",
        jumpType: Number(item.jumpType) || 1
      });
    }
    case "GetActivityList": {
      // main serves the plain banner table here; the SPA reads the reward
      // counters from GetLoadedSetting, so nothing per-user is attached
      const st = await getStatic("GetActivityList");
      return st?.data ? JSON.parse(JSON.stringify(st)) : env({ list: [] });
    }
    case "MarkAppInstalled": {
      // the browser tells us the site is running from the home screen (standalone)
      // or that the install prompt was accepted; only then is the ₹28 unlocked
      if (!phone) return { code: 4, msg: "token expired", data: null };
      await sb
        .from("g21_users")
        .update({ down_app_installed_at: new Date().toISOString() })
        .eq("phone", phone)
        .is("down_app_installed_at", null);
      return env({ installed: true });
    }
    case "ReceiveDownAppReward": {
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const { data: row } = await sb
        .from("g21_users")
        .select("down_app_installed_at, down_app_reward_at")
        .eq("phone", phone)
        .maybeSingle();
      if (row?.down_app_reward_at)
        return { code: 1, msg: "The reward has already been received", data: null };
      if (!row?.down_app_installed_at)
        return {
          code: 1,
          msg: "Add the site to your home screen first, then open it from there",
          data: null
        };
      await sb
        .from("g21_users")
        .update({ down_app_reward_at: new Date().toISOString() })
        .eq("phone", phone);
      const bal = await sb.rpc("g21_credit", { p_phone: phone, p_amount: DOWN_APP_REWARD });
      return env({ amount: DOWN_APP_REWARD, balance: Number(bal.data ?? 0) });
    }
    case "Recharge": {
      // legacy direct-credit endpoint (the old UPI shortcut called this). No
      // UI path uses it anymore; kept pending so nothing can auto-credit.
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const amount = Math.floor(Number(body?.amount) || 0);
      if (amount < 10) return { code: 1, msg: "Minimum deposit is \u20b910", data: null };
      if (amount > 50000) return { code: 1, msg: "Maximum deposit is \u20b950000", data: null };
      const res = await openOrCreatePendingOrder(phone, amount, 2);
      if (res.err) return res.err;
      return env({
        orderNo: res.orderNo,
        rechargeNumber: res.orderNo,
        amount: res.view.amount,
        state: 0,
        upiAccount: res.view.upiAccount,
        addTime: res.view.addTime,
        addTime1: res.view.addTime1,
        serverTime: res.view.serverTime,
        submitUrl: SITE + "/upi-pay?order=" + encodeURIComponent(res.orderNo)
      });
    }
    case "GetPayTypeName":
      return env({ typelist: PAY_TYPES });
    case "GetRechargeTypes":
    case "GetLocalRechargeTypes": {
      // main rejects a missing/non-positive payid with its exact error
      const payId = Number(body?.payid ?? 0);
      if (!(payId > 0))
        // main's error object carries no data field at all
        return { code: 7, msg: "the parameter 'payid' must be greater than 0 " };
      // channels for the requested payid; unknown payids fall back to the
      // full list (single-channel tenants resolve anywhere to UPI-QR)
      const channels = PAY_CHANNELS.filter((c) => c.payID === payId);
      // one tile per channel: the source table lists the TRC20 gateway three
      // times (USDT-3 / USDT-4 / USDT(TRC20)-5) and those would show up as
      // duplicate entries. Serve a single TRC20 and a single BEP20 channel.
      const uniq = (arr: typeof PAY_CHANNELS) => {
        const seen = new Set<number>();
        return arr.filter((c) => {
          if (seen.has(c.payID)) return false;
          seen.add(c.payID);
          return true;
        });
      };
      const list0 = channels.length ? uniq(channels) : uniq(PAY_CHANNELS);
      // main's two USDT tabs (payId 11 TRC20 / payId 110 BEP20) show only the
      // channel picker: their GetRechargeTypes bodies carry an empty banklist,
      // no local USDT QR block and no third-party bank list
      const usdtTab = payId === 11 || payId === 110;
      // one channel per chain, 10..100000 USDT, named after the method (the
      // source table carries three TRC20 gateways and an older 50k cap)
      const list = usdtTab
        ? [
            {
              ...(uniq(channels)[0] ||
                uniq(PAY_CHANNELS).find((c) => c.payID === payId) ||
                PAY_CHANNELS[0]),
              payName: payId === 11 ? "USDT-TRC20" : "USDT-BEP20",
              paySysName: payId === 11 ? "USDT-TRC20" : "USDT-BEP20",
              miniPrice: 10,
              maxPrice: 100000,
              // no "+2%" tag: the payout is exactly 103 per USDT
              newRechargeRiftRate: 0,
              rechargeRifts: 0,
              minRechargeRifts: 0,
              maxRechargeRifts: 0,
              vipRechargeRate: 0,
              scope: "10|50|100|500|1000|5000|10000|20000|30000|50000|80000|100000"
            }
          ]
        : list0;
      return env({
        rechargetypelist: list,
        banklist: usdtTab
          ? []
          : MAIN_BANKS.map((b) => ({
              bankID: b.id,
              bankLogo: MAIN_BANK_LOGO,
              bankName: b.name,
              reserved: "1",
              ifscCode: b.ifsc,
              bankCode: String(b.id),
              transferType: 1,
              img: ""
            })),
        localUsdtlist: [],
        thirdPayBankList: []
      });
    }
    case "GetLocalRechargeOrderV3":
    case "GetArUpiOnGoingOrder": {
      // the still-open "To Be Paid" order for a channel, or null when none is
      // open: the recharge page re-opens its countdown dialog with this
      if (!phone) return env(null);
      const payId = Number(body?.payId ?? 2);
      const { data: p } = await sb
        .from("g21_deposits")
        .select("*")
        .eq("phone", phone)
        .eq("pay_id", payId)
        .eq("state", 0)
        .is("proof_at", null)
        .order("id", { ascending: false })
        .limit(1);
      if (!p?.[0]) return env(null);
      const d = await expirePendingDeposit(p[0]);
      if (Number(d.state) !== 0) return env(null);
      const orderNo = String(d.order_no || "RC" + d.id);
      const view: any = pendingOrderView(
        orderNo,
        Number(d.amount),
        new Date(d.created_at),
        Number(d.pay_id),
        String(d.utr || ""),
        Number(d.usdt_qty || 0)
      );
      if (m === "GetArUpiOnGoingOrder") {
        // the recharge page keys its "Go pay" banner off these three fields and
        // re-opens the ArUpi page from payUrl; the cancel sheet and the bank
        // shortcut read merchantOrderNo
        view.payUrl = SITE + "/#/arupi?token=" + orderNo + "&lang=en";
        view.merchantOrderNo = orderNo;
        view.platformOrder = orderNo;
        view.buyOrderNo = orderNo;
        view.sellOrderNo = orderNo;
        view.chOrderNo = orderNo;
        view.amount = Number(d.amount);
        view.paymentExpireTime = 1781;
        view.orderStatus = String(d.utr || "") ? "1" : "0";
        view.utr = String(d.utr || "");
        view.paymentPageExpire = 0;
        view.utrSubmitSuccess = String(d.utr || "") ? 1 : 0;
        view.kycConfirmOrderStatus = 0;
        view.isCancellable = 1;
      }
      return env(view);
    }
    case "GetPayUrl": {
      // a bare string: the still-open order's ArUpi URL, "" when there is none
      // (the recharge page stores it as isArUpiPayOrder and routes with it)
      if (!phone) return env("");
      const payId = Number(body?.payId ?? 2);
      const { data: p } = await sb
        .from("g21_deposits")
        .select("*")
        .eq("phone", phone)
        .eq("pay_id", payId)
        .eq("state", 0)
        .is("proof_at", null)
        .order("id", { ascending: false })
        .limit(1);
      if (!p?.[0]) return env("");
      const live = await expirePendingDeposit(p[0]);
      if (Number(live.state) !== 0) return env("");
      const orderNo = String(live.order_no || "RC" + live.id);
      return env(SITE + "/#/arupi?token=" + orderNo + "&lang=en");
    }
    case "CreateLocalRechargeOrderV3": {
      // main-site behaviour: open a PENDING order ("To Be Paid") with a 30
      // minute payment window; nothing is credited until the UTR is submitted
      // (ArUpiSubmitUtr) or the payment is confirmed
      // (SubmitLocalRechargeCompletedV3)
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const payId = Number(body?.payId ?? 0) || 2;
      let amount = 0;
      if (payId === 11 || payId === 110) {
        const net = usdtNet(payId);
        if (!usdtNetReady(net))
          return { code: 1, msg: "USDT deposit is temporarily unavailable, please use another method", data: null };
        if (!(Number(body?.amount) > 0))
          return { code: 1, msg: "Please enter the deposit amount", data: null };
        const usdt = Number(body?.amount) || 0;
        if (usdt < 10) return { code: 1, msg: "Minimum deposit is 10 USDT", data: null };
        if (usdt > 100000)
          return { code: 1, msg: "Maximum deposit is 100000 USDT", data: null };
        const ch = PAY_CHANNELS.find((x) => x.payID === payId);
        // 1 USDT = ₨103 exactly (10 USDT = 1030): the gateway's "rift" bonus is
        // not offered on USDT, and an odd quantity is trimmed to the ten below
        amount = Math.floor((usdt * USDT_INR_RATE) / 10) * 10;
      } else {
        // deposits are whole tens: any value in the channel band is fine
        // (220, 230, 450...), a stray rupee digit is trimmed (236 -> 230)
        amount = Math.floor((Number(body?.amount) || 0) / 10) * 10;
        if (amount < 10)
          return { code: 1, msg: "Minimum deposit is ₹10", data: null };
        if (amount > 100000)
          return { code: 1, msg: "Maximum deposit is ₹100000", data: null };
      }
      // an open order for this channel is returned instead of a fresh one,
      // like the main site's "you still have an order that has not been
      // completed, please complete it first" rule
      const res = await openOrCreatePendingOrder(
        phone,
        amount,
        payId,
        payId === 11 || payId === 110 ? String(body?.transferOutAddress || "") : "",
        payId === 11 || payId === 110 ? Number(body?.amount) || 0 : 0
      );
      if (res.err) return res.err;
      return env(res.view);
    }
    case "CreateThirdRechargeOrderV3": {
      // the UPI-QR and both USDT tabs submit here: open a PENDING ("To Be
      // Paid") order with its 30-minute payment window and hand back the
      // hosted payment page — the app's Fe() opens submitUrl in a new
      // window. Nothing is credited until the UTR / sender is confirmed.
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const payId = Number(body?.payId ?? 0) || 2;
      const ch = PAY_CHANNELS.find((c) => c.payID === payId) || PAY_CHANNELS[0];
      let amount = 0;
      if (payId === 11 || payId === 110) {
        const net = usdtNet(payId);
        if (!usdtNetReady(net))
          return { code: 1, msg: "USDT deposit is temporarily unavailable, please use another method", data: null };
        if (!(Number(body?.amount) > 0))
          return { code: 1, msg: "Please enter the deposit amount", data: null };
        const usdt = Number(body?.amount) || 0;
        if (usdt < 10) return { code: 1, msg: "Minimum deposit is 10 USDT", data: null };
        // the served USDT channel band is 10..100000 USDT on both chains
        const maxUsdt = 100000;
        if (usdt > maxUsdt)
          return { code: 1, msg: "Maximum deposit is " + maxUsdt + " USDT", data: null };
        // 1 USDT = ₨103 exactly (10 USDT = 1030): no rift bonus on USDT, and an
        // odd quantity is trimmed down to the ten below
        amount = Math.floor((usdt * USDT_INR_RATE) / 10) * 10;
      } else {
        // the UPI channels (UPI-QR / UPI2-QR) take any whole-ten amount inside
        // their own band (100..10000 / 100..2000); the minimum and maximum are
        // checked on the trimmed value so the order never falls outside it
        amount = Math.floor((Number(body?.amount) || 0) / 10) * 10;
        const min = Number(ch?.miniPrice ?? 10);
        if (amount < min)
          return { code: 1, msg: "Minimum deposit is \u20b9" + min, data: null };
        const max = Number(ch?.maxPrice ?? 10000);
        if (amount > max)
          return { code: 1, msg: "Maximum deposit is \u20b9" + max, data: null };
      }
      const usdtQty = payId === 11 || payId === 110 ? Number(body?.amount) || 0 : 0;
      const res = await openOrCreatePendingOrder(phone, amount, payId, "", usdtQty);
      if (res.err) return res.err;
      if (isUpiPayId(payId)) {
        // UPI channels open the in-app ArUpi page instead of a hosted one:
        // the client reads ?token= off submitUrl, stores it as ar_p_t and
        // pushes the "arupi" route itself (submitType 16 + ArUpi payTypeId)
        const orderNo = encodeURIComponent(res.orderNo);
        return env({
          payTypeId: 26001,
          submitType: 16,
          scanCodePay: false,
          formUrl: "",
          formBody: {},
          redirectUrl: "",
          submitUrl: SITE + "/#/arupi?token=" + orderNo + "&lang=en",
          recommandAmountList: [],
          onGoingOrder: { token: res.orderNo, isCancellable: 1, hasPendingAppealOrder: 0 },
          state: 0,
          ...res.view
        });
      }
      return env({
        // Fe(): scanCodePay false + submitUrl truthy -> openPayment(submitUrl)
        scanCodePay: false,
        formUrl: "",
        formBody: {},
        redirectUrl: "",
        // pending=1 tells the hosted page this order was already open: it shows
        // the "Order not completed" sheet (continue to pay / cancel) instead of
        // dropping the player straight onto a second payment screen
        submitUrl:
          SITE +
          "/usdt-pay?order=" +
          encodeURIComponent(res.orderNo) +
          (res.created ? "" : "&pending=1"),
        state: 0,
        ...res.view
      });
    }
    case "GetLocalRechargeOrderInfoV3": {
      // order status poll: 0 = still "To Be Paid" (stay), 1 = completed,
      // anything else = cancelled/failed. Read by order number only, no token:
      // the hosted pay pages must keep showing the deposit screen even when the
      // browser session is dead. The order no is a 20-char random capability and
      // every mutation stays owner-locked (settleDeposit / cancelDeposit match
      // the caller's phone against the order's phone; admin settles via RPC).
      const orderNo = String(body?.orderNo || "");
      if (!orderNo) return env(null);
      let { data: p } = await sb
        .from("g21_deposits")
        .select("*")
        .eq("order_no", orderNo)
        .maybeSingle();
      if (!p) return env(null);
      const isUsdt0 = Number(p.pay_id) === 11 || Number(p.pay_id) === 110;
      // the recharge dialog polls this while the order is open, so an on-chain
      // payment lands even when the payer closed the hosted pay page
      if (isUsdt0 && Number(p.state) !== 1 && Number(p.state) !== 6) {
        await watchUsdt();
        ({ data: p } = await sb
          .from("g21_deposits")
          .select("*")
          .eq("order_no", orderNo)
          .maybeSingle());
        if (!p) return env(null);
      }
      const isUsdt = Number(p.pay_id) === 11 || Number(p.pay_id) === 110;
      const usdt = isUsdt ? usdtNet(Number(p.pay_id)) : null;
      const isUpi = isUpiPayId(Number(p.pay_id));
      return env({
        orderNo: p.order_no,
        state: Number(p.state),
        amount: Number(p.amount),
        addTime: fmtTime(new Date(p.created_at)),
        addTime1: fmtTime(new Date(new Date(p.created_at).getTime() + PENDING_WINDOW_MS)),
        serverTime: fmtTime(new Date()),
        upiAccount: isUpi ? upiVpaOf(Number(p.pay_id)) : "",
        bankName: usdt ? usdt.name : "",
        usdtType: usdt ? usdt.type : 0,
        usdtId: usdt ? (usdt.payId === 110 ? 2 : 1) : 0,
        usdtAmount: Number(p.usdt_qty || 0),
        rechargeAddress: usdt ? usdt.address : "",
        transferOutAddress: String(p.utr || ""),
        network: String(p.chain_net || ""),
        txid: String(p.chain_tx || ""),
        failReason: String(p.fail_reason || "")
      });
    }
    case "GetUsdtPayOrder":
    case "GetUsdtPayStatus": {
      // the hosted pay page's poll: runs a chain scan, then reports the order.
      // Same capability rule as GetLocalRechargeOrderInfoV3 (order no only, no
      // token -- the page must keep working when the browser session is dead).
      const orderNo = String(body?.orderNo || body?.order || "").trim();
      if (!orderNo) return env(null);
      await watchUsdt();
      const { data } = await sb
        .from("g21_deposits")
        .select("*")
        .eq("order_no", orderNo)
        .maybeSingle();
      if (!data) return env(null);
      const d: any = data;
      const payId = Number(d.pay_id);
      const st = Number(d.state);
      const status = st === 1 ? "success" : st === 6 ? "cancelled" : st === 2 ? "failed" : "create";
      // only the network the order was opened on: a Tron order shows the Tron
      // address, a BEP20 order shows the Binance one. The watcher still accepts
      // a transfer on the other chain, so a payer who switches tabs is safe.
      const nets = usdtNetsReady().filter((n) => n.payId === payId);
      let balance = 0;
      if (status === "success") {
        const { data: w } = await sb
          .from("g21_wallets")
          .select("balance")
          .eq("phone", d.phone)
          .maybeSingle();
        balance = Number((w as any)?.balance || 0);
      }
      const createdMs = new Date(d.created_at).getTime();
      return env({
        id: String(d.order_no),
        orderNo: String(d.order_no),
        orderNumber: String(d.order_no),
        status,
        currency: "USDT",
        amount: Number(d.usdt_qty) || 0,
        inrAmount: Number(d.amount) || 0,
        payable: status === "create",
        networks: nets.map((n) => ({ code: n.code, name: n.name, address: n.address })),
        expirationTime: createdMs + PENDING_WINDOW_MS,
        payableUntil: createdMs + USDT_PAY_GRACE_MS,
        currentTime: Date.now(),
        returnUrl: SITE + "/#/wallet",
        supportEmail: "mail@21clubs.site",
        network: String(d.chain_net || ""),
        txid: String(d.chain_tx || ""),
        balance,
        reason: String(d.fail_reason || "")
      });
    }
    case "CancelUsdtPayOrder": {
      // the hosted USDT page's own cancel: the order number is the capability
      // (same rule as the status poll), and only an order that never received a
      // transfer and was never reported as paid can be closed by the player.
      // Closing it frees the USDT channel so a fresh order can be opened.
      const orderNo = String(body?.orderNo || body?.order || "").trim();
      if (!orderNo) return { code: 1, msg: "Order not found", data: null };
      const { data: row } = await sb
        .from("g21_deposits")
        .select("id, state, pay_id, proof_at, chain_tx")
        .eq("order_no", orderNo)
        .maybeSingle();
      if (!row) return { code: 1, msg: "Order not found", data: null };
      const payId = Number(row.pay_id);
      if (payId !== 11 && payId !== 110)
        return { code: 1, msg: "This order cannot be cancelled here", data: null };
      const st = Number(row.state);
      if (st === 1) return { code: 1, msg: "This order has already been paid", data: null };
      if (st === 6) return env({ success: true, orderNo, state: 6, already: true });
      if (st !== 0) return { code: 1, msg: "This order can no longer be cancelled", data: null };
      if (String(row.chain_tx || ""))
        return {
          code: 1,
          msg: "A transfer has already been received for this order, contact customer support",
          data: null
        };
      if (row.proof_at)
        return {
          code: 1,
          msg: "This order is under review. Contact customer support instead of cancelling",
          data: null
        };
      const { data: up } = await sb
        .from("g21_deposits")
        .update({ state: 6 })
        .eq("id", Number(row.id))
        .eq("state", 0)
        .select("id");
      if (!up || !up.length)
        return { code: 1, msg: "This order can no longer be cancelled", data: null };
      return env({ success: true, orderNo, state: 6 });
    }
    case "SubmitLocalRechargeCompletedV3": {
      // the user confirms the off-site payment (USDT transfer / bank slip):
      // record the transfer reference and keep the order "To Be Paid" until the
      // operator approves it -- no auto-credit for any channel
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const orderNo = String(body?.orderNo || body?.orderNumber || "");
      if (!orderNo) return env(true);
      const utr = String(body?.transferOutAddress || body?.utr || "");
      const out = await submitDepositProof(phone, orderNo, utr, "manual");
      if (out.code !== 0) return out;
      return env({ success: true, orderNo, review: true });
    }
    case "GetRechargeCategoryUsableCoupon":
    case "GetRechargeCategoryCoupon":
      return env({ couponlist: [] });
    case "GetCurrentUnReceivedCoupon": {
      if (!phone) return env([]);
      const { data } = await sb
        .from("g21_coupons")
        .select("id, code, amount")
        .eq("phone", phone)
        .is("claimed_at", null);
      return env(
        (data || []).map((c: any) => ({
          userRechargeCouponId: Number(c.id),
          couponId: Number(c.id),
          couponCode: c.code,
          amount: Number(c.amount),
          rechargeAmount: 0,
          validTime: fmtTime(new Date(Date.now() + 86400000)),
          status: 0
        }))
      );
    }
    case "ReceiveCoupon": {
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const ids: number[] = []
        .concat(Array.isArray(body?.ids) ? body.ids : body?.id ? [body.id] : [])
        .map(Number)
        .filter((n) => n > 0);
      let total = 0;
      for (const id of ids) {
        const { data } = await sb
          .from("g21_coupons")
          .select("id, amount, claimed_at")
          .eq("id", id)
          .eq("phone", phone)
          .maybeSingle();
        if (!data || data.claimed_at) continue;
        await sb
          .from("g21_coupons")
          .update({ claimed_at: new Date().toISOString() })
          .eq("id", id);
        total += Number(data.amount);
      }
      if (total > 0) await sb.rpc("g21_credit", { p_phone: phone, p_amount: total });
      return env({ amount: total });
    }
    case "GetInvitedWheelInfo": {
      if (phone) await wheelRow(phone);
      return env(await wheelInfo(phone));
    }
    case "SpinInvitedWheel": {
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const prize = await wheelPrize(hashStr(phone + "#" + Date.now()));
      const res: any = await sb.rpc("g21_spin_wheel", { p_phone: phone, p_prize: prize });
      if (res.error) {
        console.error("g21_spin_wheel failed", res.error);
        return { code: 1, msg: "Spin failed, please try again", data: null };
      }
      if (!res.data?.ok)
        return { code: 1, msg: "No spins left, invite friends to get more", data: null };
      const info = await wheelInfo(phone);
      return env({
        ...info,
        isFirstInvitedWheel: false,
        firstInvitedWheelDatas: [],
        isWin: prize > 0,
        prizeAmount: prize,
        amount: prize,
        balance: Number((await getUser(phone)).amount)
      });
    }
    case "SubmitInvitedWheelWithdraw": {
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const amount = Math.floor(Number(body?.amount) || 0);
      const w = await wheelRow(phone);
      if (amount <= 0 || amount > Number(w.won))
        return { code: 1, msg: "Amount is unavailable", data: null };
      if (Number(w.won) < 500)
        return { code: 1, msg: "You can cash out when the wheel balance reaches 500", data: null };
      const upd = await sb.from("g21_wheel").update({ won: Number(w.won) - amount }).eq("phone", phone);
      if (upd.error) console.error("wheel won update failed", upd.error);
      const ins = await sb.from("g21_wheel_withdraws").insert({ phone, amount, state: 2 });
      if (ins.error) console.error("WHEEL_WITHDRAW_INSERT_ERR", JSON.stringify(ins.error));
      await sb.rpc("g21_credit", { p_phone: phone, p_amount: amount });
      return env({ amount, info: await wheelInfo(phone) });
    }
    case "GetUserInvitedWheelWithdrawList": {
      const empty = { list: [], pageNo: 1, totalPage: 1, totalCount: 0 };
      if (!phone) return env(empty);
      const pn = Number(body?.pageNo || 1);
      const ps = Number(body?.pageSize || 10);
      const { data, count } = await sb
        .from("g21_wheel_withdraws")
        .select("id, amount, state, created_at", { count: "exact" })
        .eq("phone", phone)
        .order("id", { ascending: false })
        .range((pn - 1) * ps, pn * ps - 1);
      const list = ((data || []) as any[]).map((x: any) => ({
        orderNo: String(x.id),
        auditState: Number(x.state),
        withdrawAmount: Number(x.amount),
        createTime: fmtTime(new Date(x.created_at))
      }));
      return env({ list, pageNo: pn, totalPage: Math.max(1, Math.ceil((count || 0) / ps)), totalCount: count || 0 });
    }
    case "GetInvitedWheelRules":
      // main serves the rules as one raw HTML string (rendered with innerHTML)
      return env(
        '<div><font dir="auto" style="vertical-align: inherit;"><font dir="auto" style="vertical-align: inherit;">1.When the cumulative amount reaches ₹500, you can cashout apply for withdrawal.</font></font></div><div><br></div><div><font dir="auto" style="vertical-align: inherit;"><font dir="auto" style="vertical-align: inherit;">2.Invite a friend to join as your downline and have them make a deposit to receive 1 free spin and invite more friends will get more many free spin.</font></font></div><div><br></div><div><font dir="auto" style="vertical-align: inherit;"><font dir="auto" style="vertical-align: inherit;">3.The activity lasts for 3 days. After the activity period ends, accumulated rewards will be reset, and the activity will start new.</font></font></div><div><br></div><div><font dir="auto" style="vertical-align: inherit;"><font dir="auto" style="vertical-align: inherit;">4.Each user can enjoy 1 free spin opportunity per day. The spin count resets at 24:00 each day.</font></font></div><div><br></div><div><font dir="auto" style="vertical-align: inherit;"><font dir="auto" style="vertical-align: inherit;">5.After approval of the application, the bonus will be directly credited into your wallet.</font></font></div><div><br></div><div><font dir="auto" style="vertical-align: inherit;"><font dir="auto" style="vertical-align: inherit;">6.The bonus requires a turnover of one time before withdrawal.</font></font></div><div><br></div><div><font dir="auto" style="vertical-align: inherit;"><font dir="auto" style="vertical-align: inherit;">NOTE:</font></font></div><div><font dir="auto" style="vertical-align: inherit;"><font dir="auto" style="vertical-align: inherit;">The interpretation of the activity is reserved by </font></font><a href="https://www.21clubs.site" target="_blank">21 Clubs</a><font dir="auto" style="vertical-align: inherit;"><font dir="auto" style="vertical-align: inherit;"> If you have any questions, please contact your agent.</font></font></div>'
      );
    case "GetTreasureChestPopupItems":
      return env([]);
    case "NewPromotion": {
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const me = await getUser(phone);
      const code = me.referralCode || randomInviteCode();
      const friends = await invitedFriends(phone, code);
      const { data: bonus } = await sb
        .from("g21_referral_bonus")
        .select("amount, created_at")
        .eq("referrer", phone);
      const earned = (bonus || []).reduce((s: number, b: any) => s + Number(b.amount), 0);
      const yKey = istDayKey(Date.now() - 86400000);
      const yesterday = (bonus || [])
        .filter((b: any) => istDayKey(b.created_at) === yKey)
        .reduce((s: number, b: any) => s + Number(b.amount), 0);
      const depositors = friends.filter((f: any) => Number(f.total_recharge || 0) > 0);
      const depositSum = depositors.reduce((s: number, f: any) => s + Number(f.total_recharge || 0), 0);
      const newToday = friends.filter(
        (f: any) => istDayKey(f.created_at) === istDayKey(Date.now())
      ).length;
      return env({
        mylink: SITE + "/#/register?r_code=" + code,
        aglink: code,
        mycode: code,
        children_Lv_1_Count: friends.length,
        children_Lv_Count_X: friends.length,
        children_Lv_1_Count_Add: newToday,
        children_Lv_Count_X_Add: newToday,
        // the page prints these as "Number of register", so they carry the
        // running total, not just today's newcomers
        children_Lv_1_Count_Add_Yesterday: friends.length,
        children_Lv_Count_X_Add_Yesterday: friends.length,
        children_Lv_1_RechargesSumCount: depositors.length,
        children_Lv_RechargesSumCount: depositors.length,
        children_Lv_1_FirstRechargesCount: depositors.length,
        children_Lv_FirstRechargesCount: depositors.length,
        children_Lv_1_RechargesSumAmount: depositSum,
        children_Lv_RechargesSumAmount: depositSum,
        children_Lv_RebateAmount_Yesterday: yesterday,
        children_Lv_1_RebateAmount_Yesterday: yesterday,
        children_Lv_RebateAmount_Week: earned,
        children_Lv_1_RebateAmount_X_Yesterday: 0,
        children_Lv_RebateAmount: earned
      });
    }
    case "GetInviteRecord":
    case "GetInvitedUserList":
    case "GetTeamPartnerList":
    case "GetMyCommissionList":
      return env({ list: [], pageNo: 1, totalPage: 0, totalCount: 0 });
    case "GetMessageList": {
      // personal notifications, built from what actually happened on the account
      if (!phone) return env({ list: [], pageNo: 1, totalPage: 1, totalCount: 0 });
      const pageNo = Number(body?.pageNo || 1);
      const pageSize = Number(body?.pageSize || 20);
      const items: any[] = [];
      const push = (id: string, at: string, title: string, messages: string) =>
        items.push({
          messageID: Number(hashStr(id)),
          addTime: fmtTime(new Date(at)),
          state: 1,
          stateName: "have read",
          title,
          messages
        });
      const me = await getUser(phone);
      push("welcome#" + phone, me.addTime, "WELCOME TO 21 CLUB", "Your account is ready. Start with the 30s WinGo game and win big!");
      const { data: deps } = await sb
        .from("g21_deposits")
        .select("id, amount, created_at")
        .eq("phone", phone)
        .order("id", { ascending: false })
        .limit(50);
      for (const d of deps || [])
        push(
          "dep#" + d.id,
          d.created_at,
          "DEPOSIT SUCCESSFUL",
          'Congratulations on your successful deposit, thank you for your trust and support of this platform, we wish you happy playing and good luck! Your account has received. {{{' +
            Number(d.amount).toFixed(2) +
            "}}}"
        );
      const { data: prizes } = await sb
        .from("g21_wheel_prizes")
        .select("id, amount, created_at")
        .eq("phone", phone)
        .order("id", { ascending: false })
        .limit(50);
      for (const w of prizes || [])
        push(
          "wheel#" + w.id,
          w.created_at,
          '"Lucky Wheel" REWARD',
          "You won ₹" + Number(w.amount).toFixed(2) + " on the Invite Wheel. Keep inviting friends for more spins."
        );
      const { data: bonus } = await sb
        .from("g21_referral_bonus")
        .select("id, amount, created_at")
        .eq("referrer", phone);
      for (const b of bonus || [])
        push(
          "ref#" + b.id,
          b.created_at,
          "REFERRAL BONUS",
          "A friend you invited deposited ₹200 or more. ₹" +
            Number(b.amount).toFixed(2) +
            " has been added to your wallet."
        );
      const { data: bonusIn } = await sb
        .from("g21_referral_bonus")
        .select("id, amount, created_at")
        .eq("referred", phone);
      for (const b of bonusIn || [])
        push(
          "refin#" + b.id,
          b.created_at,
          "REFERRAL BONUS",
          "Your first ₹200 deposit unlocked the referral bonus. ₹" +
            Number(b.amount).toFixed(2) +
            " has been added to your wallet."
        );
      items.sort((a, b) => (a.addTime < b.addTime ? 1 : -1));
      const list = items.slice((pageNo - 1) * pageSize, pageNo * pageSize);
      return env({
        list,
        pageNo,
        totalPage: Math.max(1, Math.ceil(items.length / pageSize)),
        totalCount: items.length
      });
    }
    case "GetSitePopMsgList":
      return env([]);
    case "GetCustomerServiceTypelist":
      return env([]);
    case "GetAllowBetSetting": {
      // Keep canDirectToGame true so the client's pre-game gate is bypassed and
      // the click reaches GetGameUrl, where the zero-deposit rule is enforced
      // server-side as code 1003 (rendered as the "Error: 1003 / Game requires
      // recharge to enter" toast). The recharge counts are returned for real.
      const st = phone ? await depositTotals(phone) : { count: 0, total: 0 };
      return env({
        allowNoRechargeGame: "0",
        userRechargeTimes: st.count,
        lowestRechargeAmountToGame: 0,
        userRechargeAmount: st.total,
        canDirectToGame: true
      });
    }
    case "GetGameUrl": {
      // server-side backstop of the same rule: any game-entry URL for a
      // zero-deposit account answers 1003, which the client renders as the
      // "Error: 1003 / Game requires recharge to enter" box. Covers the paths
      // that open a game without the AllowBetSetting gate (ChangLong etc.).
      if (phone) {
        const st = await depositTotals(phone);
        if (st.count === 0)
          return {
            code: 1,
            msg: "Game requires recharge to enter",
            msgCode: 1003,
            data: null
          };
      }
      const gc = String(body?.gameCode || "WinGo_30S");
      const lot = gc.split("_")[0] || "WinGo";
      // a lottery game always opens the in-app SaaS view, even though the lobby
      // tags it with vendorCode "ARLottery"; everything else is a mini game
      if (!familyOf(gc)) {
        const name = String(body?.gameName ?? body?.gameNameEn ?? gc);
        const hay = (name + " " + gc).toLowerCase();
        // Only the games we actually run are mapped. Every other tile belongs to
        // an outside provider; sending it to a random mini game made tapping one
        // game open another, so unknown tiles land on a clear notice instead.
        const key = /\bdice\b/.test(hay)
          ? "dice"
          : /\bmines?\b|\bgems?\b/.test(hay)
            ? "mines"
            : /chicken|rooster|\bhen\b|cross the road/.test(hay)
              ? "chicken"
              : /\bcrash\b|aviator|plane|jet|flight|rocket|limbo|flying/.test(hay)
                ? "crash"
                : "none";
        return env({
          url:
            SITE +
            "/play/?g=" +
            key +
            "&n=" +
            encodeURIComponent(name) +
            "&t=" +
            encodeURIComponent(phone ? "g21." + phone + "." + (await sessionOf(phone)) : ""),
          vendorCode: body?.vendorCode || "",
          gameCode: gc,
          gameName: name
        });
      }
      // the app reads Token with URL.searchParams, so it has to sit in the real
      // query string (before the "#") — anything after the hash is invisible there
      return env({
        url:
          SITE +
          "/?Token=g21." +
          (phone ? phone + "." + (await sessionOf(phone)) : "9000000000") +
          "&Skin=red&Lang=en&gameCode=" +
          encodeURIComponent(gc) +
          "#/",
        vendorCode: "ARLottery",
        gameCode: gc,
        gameName: gameDisplayName(gc)
      });
    }
    case "GetBalance":
      if (phone) {
        await settlePhone(phone);
        return env({ amount: (await getUser(phone)).amount });
      }
      return { code: 4, msg: "token expired", data: null };
    case "GetBalanceByARGame":
      if (phone) {
        await settlePhone(phone);
        return env((await getUser(phone)).amount);
      }
      return { code: 4, msg: "token expired", data: null };
    case "GetARGameAndPlatWallets":
    case "GetSaasAllwallets":
    case "GetAllwallets": {
      let balance = 10;
      let totalW = 0;
      let totalR = 0;
      if (phone) {
        await settlePhone(phone);
        balance = (await getUser(phone)).amount;
        // lifetime totals, like the main site (not the current balance)
        const { data: wds } = await sb.from("g21_withdrawals").select("amount").eq("phone", phone);
        totalW = ((wds || []) as any[]).reduce((s2: number, r: any) => s2 + Number(r.amount || 0), 0);
        const { data: dps } = await sb.from("g21_deposits").select("amount").eq("phone", phone);
        totalR = ((dps || []) as any[]).reduce((s2: number, r: any) => s2 + Number(r.amount || 0), 0);
      }
      return env({
        totalWithdraw: totalW,
        totalRecharge: totalR,
        isShowWalletTotalCT: "1",
        // the SPA runs with the saas balance switch on, so the wallet circle
        // sums this list: main's full vendor set, real money under Lottery
        thidGameBalanceList: WALLETS.map((v) => ({
          vendorCode: v,
          balance: v === "Lottery" ? balance : 0
        })),
        platWalletList: []
      });
    }
    case "RecoverBalance":
    case "RecoverSaasBalance": {
      const amt = phone ? (await getUser(phone)).amount : 0;
      return env({ amount: amt });
    }
    case "RefreshToken": {
      // re-issue the CURRENT session — never rotate here. Rotating on refresh
      // was what made "token expired" fire constantly: a retry in one tab
      // invalidated every other open client, and two refreshing tabs could
      // ping-pong each other out of the session.
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const sess = await sessionOf(phone);
      if (!sess) return { code: 4, msg: "token expired", data: null };
      return env(loginPayload(phone, sess));
    }
    case "GetRechargeRecord": {
      if (!phone) return env({ list: [], totalPage: 1, totalCount: 0 });
      const pageNo = Number(body?.pageNo || 1);
      const pageSize = Number(body?.pageSize || 10);
      // the history tabs filter by channel: "all" (-1 / 0 / missing) keeps
      // everything, a real payId keeps only that deposit channel
      const wantedPay = Number(
        body?.payId ?? body?.payid ?? body?.payID ?? body?.type ?? -1
      );
      const wantedType = Number(body?.payTypeId ?? body?.payTypeID ?? body?.typeId ?? 0);
      const wantedState = Number(body?.state ?? -1);
      // the two USDT tabs (11 = TRC20, 110 = BEP20) share one type name, and
      // the app sometimes sends the type id instead of the pay id
      const USDT_PAYS = [11, 110];
      let payFilter: number[] = [];
      if (wantedPay > 0) payFilter = [wantedPay];
      else if (wantedType > 0) {
        const t = PAY_TYPES.find((p: any) => p.payTypeID === wantedType);
        if (t) payFilter = [t.payID];
        else if (USDT_PAYS.includes(wantedType)) payFilter = USDT_PAYS;
      }
      let q = sb.from("g21_deposits").select("*", { count: "exact" }).eq("phone", phone);
      if (payFilter.length === 1) q = q.eq("pay_id", payFilter[0]);
      else if (payFilter.length > 1) q = q.in("pay_id", payFilter);
      if (wantedState >= 0) q = q.eq("state", wantedState);
      // main's row shape exactly (amounts as numbers, no stateName/utr keys)
      const mapDep = (d: any) => {
        const pay = PAY_TYPES.find((t: any) => t.payID === Number(d.pay_id)) || PAY_TYPES[0];
        const amt = Number(d.amount);
        const state = Number(d.state); // 0 = To Be Paid, 1 = Completed, 2 = Failed, 6 = Cancelled
        return {
          userID: 888888 + (hashStr(phone) % 100000),
          rechargeNumber: d.order_no || "RC" + d.id,
          addTime: fmtTime(new Date(d.created_at)),
          type: pay.payTypeID,
          isV3: true,
          state,
          uRate: 0,
          orderUGold: 0,
          uGold: 0,
          payID: pay.payID,
          payName: pay.payName,
          groupID: 0,
          payTypeId: pay.payTypeID,
          payTypeName: pay.payName,
          code: pay.payName,
          workOrderIds: null,
          price: amt,
          orderAmount: amt,
          serviceFeeRate: 0,
          paidAmount: amt,
          serviceFee: 0,
          actualAmount: amt,
          quickBonusAmount: 0,
          rechargeLevelBonusAmount: 0,
          vipBonusAmount: 0,
          currency: "INR",
          couponBonusAmount: 0,
          orderTotalActualAmount: amt,
          isMemberCancelled: null,
          // the 12-digit UPI reference, shown on the row like the live site
          utr: String(d.utr || ""),
          transactionNo: String(d.utr || ""),
          // operator remark from the verify desk; empty when none was typed
          remarks: String(d.remarks || "")
        };
      };
      // money the desk pushed into the wallet belongs in this history too, so a
      // fund transfer reads as an "Admin" (or "Owner") deposit on the player's
      // side. Only the unfiltered / completed views include them.
      const showAdjust = payFilter.length === 0 && (wantedState < 0 || wantedState === 1);
      if (showAdjust) {
        const [depsRes, trsRes] = await Promise.all([
          sb.from("g21_deposits").select("*").eq("phone", phone).order("id", { ascending: false }).limit(500),
          sb
            .from("g21_admin_transfers")
            .select("id, amount, note, created_by, created_at")
            .eq("to_phone", phone)
            .gt("amount", 0)
            .order("id", { ascending: false })
            .limit(500)
        ]);
        const who = Array.from(
          new Set(((trsRes.data || []) as any[]).map((t) => String(t.created_by || "")))
        ).filter(Boolean);
        let roles: Record<string, string> = {};
        if (who.length) {
          const { data: adm } = await sb
            .from("g21_admin_users")
            .select("username, role")
            .in("username", who);
          roles = ((adm || []) as any[]).reduce((m: any, a: any) => {
            m[String(a.username)] = String(a.role);
            return m;
          }, {});
        }
        const items: any[] = [
          ...((depsRes.data || []) as any[]).map((d) => ({
            ts: new Date(d.created_at).getTime(),
            row: mapDep(d)
          })),
          ...((trsRes.data || []) as any[]).map((t) => {
            const role = roles[String(t.created_by)] || "admin";
            const label = role === "owner" || role === "root" ? "Owner" : "Admin";
            const amt = Number(t.amount);
            return {
              ts: new Date(t.created_at).getTime(),
              row: {
                userID: 888888 + (hashStr(phone) % 100000),
                rechargeNumber: "TR" + String(t.id).padStart(12, "0"),
                addTime: fmtTime(new Date(t.created_at)),
                type: 0,
                isV3: true,
                state: 1,
                uRate: 0,
                orderUGold: 0,
                uGold: 0,
                payID: 0,
                payName: label,
                groupID: 0,
                payTypeId: 0,
                payTypeName: label,
                code: label,
                workOrderIds: null,
                price: amt,
                orderAmount: amt,
                serviceFeeRate: 0,
                paidAmount: amt,
                serviceFee: 0,
                actualAmount: amt,
                quickBonusAmount: 0,
                rechargeLevelBonusAmount: 0,
                vipBonusAmount: 0,
                currency: "INR",
                couponBonusAmount: 0,
                orderTotalActualAmount: amt,
                isMemberCancelled: null,
                utr: "",
                transactionNo: "",
                remarks: String(t.note || "")
              }
            };
          })
        ];
        items.sort((a, b) => b.ts - a.ts);
        const totalCount = items.length;
        const start = (pageNo - 1) * pageSize;
        return env({
          list: items.slice(start, start + pageSize).map((x) => x.row),
          pageNo,
          totalPage: Math.max(1, Math.ceil(totalCount / pageSize)),
          totalCount
        });
      }
      const { data, count } = await q
        .order("id", { ascending: false })
        .range((pageNo - 1) * pageSize, pageNo * pageSize - 1);
      return env({
        list: (data || []).map(mapDep),
        pageNo,
        totalPage: Math.max(1, Math.ceil((count || 0) / pageSize)),
        totalCount: count || 0
      });
    }
    case "ArUpiSubmitUtr": {
      // back-fill the payment reference from the history sheet: {orderNumber,
      // utr} -> record the UTR and leave the order "To Be Paid" for review; the
      // balance is only credited when the operator approves it in the panel
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const orderNumber = String(body?.orderNumber || body?.orderNo || "").trim();
      const utr = String(body?.utr || body?.tranRefId || "").trim();
      if (!orderNumber) return { code: 1, msg: "Order not found", data: null };
      if (utr.length < 12) return { code: 1, msg: "Please enter the correct UTR number", data: null };
      const dep = await sb
        .from("g21_deposits")
        .select("id, state")
        .eq("phone", phone)
        .eq("order_no", orderNumber)
        .maybeSingle();
      if (dep.data) {
        if (await utrAlreadyUsed(utr, Number((dep.data as any).id)))
          return { code: 1, msg: "This UTR has already been used", data: null };
        const out = await submitDepositProof(phone, orderNumber, utr, "utr");
        if (out.code !== 0) return out;
        return env({ success: true, orderNo: orderNumber, utr, review: true });
      }
      const wd = await sb
        .from("g21_withdrawals")
        .update({ utr })
        .eq("phone", phone)
        .eq("order_no", orderNumber)
        .select("id");
      if (wd.data && wd.data.length) return env({ success: true, orderNo: orderNumber, utr });
      return { code: 1, msg: "Order not found", data: null };
    }
    case "UpRechargesBankOrder":
    case "ArUpiNoPayCancelOrder":
    case "ArUpiCancelRechargeOrder":
    case "CancelRechargeOrder": {
      // cancel a pending order (bank sheet / UPI / cancel token): the row was
      // never credited, so closing it just flips state 0 -> 6 (Cancelled)
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const orderNo = String(
        body?.orderNo || body?.orderNumber || body?.orderCancelToken || ""
      ).trim();
      if (!orderNo) return { code: 1, msg: "Order not found", data: null };
      const done = await cancelDeposit(phone, orderNo);
      if (done) return env(true);
      return { code: 1, msg: "Order not found", data: null };
    }
    case "CreateRechargeOrderAppeal": {
      // no appeal pipeline on this tenant; answer empty so the sheet closes
      if (!phone) return { code: 4, msg: "token expired", data: null };
      return env({ rechargeOrderAppealPageUrl: "" });
    }
    case "GetWithdrawLog":
    case "GetC2CWithdrawRecord": {
      if (!phone) return env({ list: [], pageNo: 1, totalPage: 1, totalCount: 0 });
      return env(await withdrawPage(phone, Number(body?.pageNo || 1), Number(body?.pageSize || 10), Number(body?.type || -1)));
    }
    case "Captcha": {
      const st = await getStatic("Captcha");
      if (st) return st;
      return env({ captchaId: "g21-" + Date.now(), backgroundImage: "", sliderImage: "" });
    }
    // ---------- invitation tasks ("Invitation bonus") ----------
    case "GetTaskList": {
      // main serves the global table here: static targets, no per-user progress
      return env({
        totalPeople: 5000,
        totalAmount: null,
        taskList: TASK_TABLE.map((t) => ({
          taskID: t.taskID,
          taskAmount: t.taskAmount,
          rechargeAmount: t.rechargeAmount,
          rechargeAmount_All: null,
          taskPeople: t.taskPeople,
          rechargePeople: 0,
          taskRechargePeople: t.taskPeople,
          efficientPeople: 1,
          title: null,
          title2: null,
          isReceive: 0,
          isFinshed: false,
          beginDate: "2000-01-01",
          endDate: "2099-01-01"
        })),
        chirldrenListDataList: null
      });
    }
    case "GetCurrentActivityTasks": {
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const me = await getUser(phone);
      const friends = await invitedFriends(phone, me.referralCode);
      const { data: claims } = await sb
        .from("g21_task_claims")
        .select("task_id, amount")
        .eq("phone", phone);
      const claimed = new Set(((claims || []) as any[]).map((c: any) => Number(c.task_id)));
      // the first friend's Rs.55 lands automatically with the referral bonus, so
      // that task must not be paid a second time
      const { data: autoPaid } = await sb
        .from("g21_referral_bonus")
        .select("id")
        .eq("referrer", phone)
        .limit(1);
      const firstPaid = !!(autoPaid && autoPaid.length);
      // main's user-specific shape, but with our real task ids so the claim
      // post {taskId} still resolves against the payout table
      const taskList = TASK_TABLE.map((t) => {
        const done = friends.filter((f: any) => Number(f.total_recharge || 0) >= t.rechargeAmount).length;
        const isReceive = claimed.has(t.taskID) || (t.taskID === 1 && firstPaid) ? 1 : 0;
        return {
          taskID: t.taskID,
          taskAmount: t.taskAmount,
          rechargeAmount: t.rechargeAmount,
          rechargeAmount_All: null,
          taskPeople: t.taskPeople,
          rechargePeople: done,
          taskRechargePeople: 0,
          efficientPeople: 0,
          title: null,
          title2: null,
          isReceive,
          isFinshed: done >= t.taskPeople,
          beginDate: null,
          endDate: null
        };
      });
      return env({ totalPeople: 0, totalAmount: 0, taskList, chirldrenListDataList: null });
    }
    case "ReceiveAward": {
      if (!phone) return { code: 4, msg: "token expired", data: null };
      // the newbie gift pack card posts { id } and no task fields
      if (body?.id && !body?.taskID && !body?.taskId) return claimNewbie(phone);
      const taskId = Number(body?.taskID ?? body?.taskId ?? 0);
      const task = TASK_TABLE.find((t) => t.taskID === taskId);
      if (!task) return { code: 1, msg: "Task not found", data: null };
      const me = await getUser(phone);
      const friends = await invitedFriends(phone, me.referralCode);
      const done = friends.filter((f: any) => Number(f.total_recharge || 0) >= task.rechargeAmount).length;
      if (done < task.taskPeople || taskId === 1)
        return { code: 1, msg: "Task is not finished yet", data: null };
      const res: any = await sb.rpc("g21_task_claim", {
        p_phone: phone,
        p_task: taskId,
        p_amount: task.taskAmount
      });
      if (!res.data?.ok) return { code: 1, msg: "Already received", data: null };
      return env({ amount: task.taskAmount, balance: res.data?.balance });
    }
    case "SetTaskOrder": {
      // the Bonus collection dialog packs invitation tasks through this action
      // with { taskId }; credit through the same guarded claim as ReceiveAward
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const taskId = Number(body?.taskId ?? body?.taskID ?? 0);
      const task = TASK_TABLE.find((t) => t.taskID === taskId);
      if (!task) return { code: 1, msg: "Task not found", data: null };
      const me = await getUser(phone);
      const friends = await invitedFriends(phone, me.referralCode);
      const done = friends.filter((f: any) => Number(f.total_recharge || 0) >= task.rechargeAmount).length;
      if (done < task.taskPeople) return { code: 1, msg: "Task is not finished yet", data: null };
      const res: any = await sb.rpc("g21_task_claim", {
        p_phone: phone,
        p_task: taskId,
        p_amount: task.taskAmount
      });
      if (!res.data?.ok) return { code: 1, msg: "Already received", data: null };
      return env({ amount: task.taskAmount, balance: res.data?.balance });
    }
    case "ReceiveReturnAwards":
      return { code: 1, msg: "No reward to receive", data: null };
    // ---------- attendance ----------
    case "GetContinuousSignInRecharges": {
      const a = phone ? await attendanceState(phone) : null;
      const st = a?.st || { today: false, count: 0, sum: 0, days: [] };
      return env({
        signIn: {
          signCount: st.count,
          isCycle: st.count >= 7 ? 1 : 0,
          signInSum: st.sum.toFixed(2)
        },
        // what today asks for, so the page can say "deposit ₹1000 today"
        todayDeposit: a ? a.deps.todaySum : 0,
        nextDay: a ? a.nextDay : 1,
        needToday: a ? a.tier.amount : SIGN_TIERS[0].amount,
        // one row per day of the seven-day cycle. A day is claimable only when
        // it is the next day of the streak AND today's deposit reached its
        // amount; missing a day restarts the cycle, so day 1 comes back first.
        signInRechargesList: SIGN_TIERS.map((t) => ({
          rechargesID: t.rechargesID,
          amount: t.amount,
          day: t.day,
          bouns: t.bouns,
          isReceive: a && t.day <= a.cycleDone ? 1 : 0,
          isCanReceive: a && a.ready && t.day === a.nextDay ? 1 : 0
        }))
      });
    }
    case "ReceiveDailyAward": {
      if (!phone) return { code: 4, msg: "token expired", data: null };
      if (body?.dailyAwardId) return claimDailyTask(phone, Number(body.dailyAwardId));
      return doSignIn(phone);
    }
    case "SetContinuousSinIn": {
      if (!phone) return { code: 4, msg: "token expired", data: null };
      return doSignIn(phone);
    }
    case "GetContinuousSinInList": {
      if (!phone) return env({ list: [], pageNo: 1, totalPage: 0, totalCount: 0 });
      const { data: rows } = await sb
        .from("g21_signins")
        .select("day, amount")
        .eq("phone", phone)
        .order("day", { ascending: false })
        .limit(365);
      const all = (rows || []) as any[];
      const daySet = new Set(all.map((r: any) => String(r.day)));
      const pageSize = Number(body?.pageSize || 20);
      const pageNo = Math.max(1, Number(body?.pageNo || 1));
      const list = all.slice((pageNo - 1) * pageSize, pageNo * pageSize).map((r: any) => {
        const d = String(r.day);
        let c = 0;
        for (let i = 0; i < 400; i++) {
          const key = new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)) - i)
            .toISOString()
            .slice(0, 10);
          if (daySet.has(key)) c++;
          else break;
        }
        return { markDayTime: d, amount: Number(r.amount), continuousDayContinue: c };
      });
      return env({ list, pageNo, totalPage: Math.max(1, Math.ceil(all.length / pageSize)), totalCount: all.length });
    }
    case "GetDailyAwardList":
      if (!phone) return env([]);
      return env(await dailyTaskList(phone, "day"));
    case "GetWeeklyAwardList":
      if (!phone) return env([]);
      return env(await dailyTaskList(phone, "week"));
    case "GetDailyAwardCount": {
      if (!phone) return env(0);
      const list = await dailyTaskList(phone, "day");
      return env(list.filter((t: any) => t.status === 1).length);
    }
    case "ReceiveWeeklyAward": {
      if (!phone) return { code: 4, msg: "token expired", data: null };
      return claimDailyTask(phone, Number(body?.weeklyAwardId || 0));
    }
    case "GetDailyAwardRecordList":
    case "GetWeeklyAwardRecordList": {
      if (!phone) return env({ list: [], pageNo: 1, totalPage: 0, totalCount: 0 });
      const { data } = await sb
        .from("g21_gift_claims")
        .select("ref, amount, created_at")
        .eq("phone", phone)
        .eq("kind", "daily-task")
        .order("created_at", { ascending: false });
      const list = ((data || []) as any[]).map((c: any) => ({
        awardId: Number(c.ref),
        awardAmount: Number(c.amount),
        createTime: fmtTime(new Date(c.created_at)),
        state: 1
      }));
      return env({ list, pageNo: 1, totalPage: 1, totalCount: list.length });
    }
    case "GetActivityCenterTabSort":
      return env([]);
    // the period selectors of the WinGo game, main site's table verbatim
    case "GetTypeList":
      return env([
        { typeID: 30, typeName: "30 second", intervalM: 0.5, scope: "1|10|100|1000", betMultiple: "1|5|10|20|50|100", sort: 100, saasGameId: 10005, gameCode: "WinGo_30S" },
        { typeID: 1, typeName: "Win 1 minute", intervalM: 1, scope: "1|10|100|1000", betMultiple: "1|5|10|20|50|100", sort: 99, saasGameId: 10001, gameCode: "WinGo_1M" },
        { typeID: 2, typeName: "Win 3 minute", intervalM: 3, scope: "1|10|100|1000", betMultiple: "1|5|10|20|50|100", sort: 98, saasGameId: 10002, gameCode: "WinGo_3M" },
        { typeID: 3, typeName: "Win 5 minute", intervalM: 5, scope: "1|10|100|1000", betMultiple: "1|5|10|20|50|100", sort: 97, saasGameId: 10003, gameCode: "WinGo_5M" }
      ]);
    case "WinTxrGetTRXtypeList":
      return env(
        [
          { typeID: 13, tabName: "Trx WinGo 1Min", intervalM: 1, scope: "1|10|100|1000", sort: 4 },
          { typeID: 14, tabName: "Trx WinGo 3Min", intervalM: 3, scope: "1|10|100|1000", sort: 3 },
          { typeID: 15, tabName: "Trx WinGo 5Min", intervalM: 5, scope: "1|10|100|1000", sort: 2 },
          { typeID: 16, tabName: "Trx WinGo 10Min", intervalM: 10, scope: "1|10|100|1000", sort: 1 }
        ].map((t) => ({ ...t, gamePresentation: null, betMultiple: "1|5|10|20|50|100" }))
      );
    case "GetK3TypeList":
      return env(
        [
          { typeID: 9, tabName: "K3 1Min", intervalM: 1, scope: "1|10|100|1000", sort: 4 },
          { typeID: 10, tabName: "K3 3Min", intervalM: 3, scope: "1|10|100|1000", sort: 3 },
          { typeID: 11, tabName: "K3 5Min", intervalM: 5, scope: "1|10|100|1000", sort: 2 },
          { typeID: 12, tabName: "K3 10Min", intervalM: 10, scope: "1|10|100|1000", sort: 1 }
        ].map((t) => ({ ...t, gamePresentation: null, betMultiple: "1|5|10|20|50|100" }))
      );
    case "Get5DtypeList":
      return env(
        [
          { typeID: 5, tabName: "5D 1Min", intervalM: 1, scope: "1|10|100|1000", sort: 4 },
          { typeID: 6, tabName: "5D 3Min", intervalM: 3, scope: "1|10|100|1000", sort: 3 },
          { typeID: 7, tabName: "5D 5Min", intervalM: 5, scope: "1|10|100|1000", sort: 2 },
          { typeID: 8, tabName: "5D 10Min", intervalM: 10, scope: "1|10|100|1000", sort: 1 }
        ].map((t) => ({ ...t, gamePresentation: null, betMultiple: "1|5|10|20|50|100" }))
      );
    case "GetPeriodCardInfo":
      return env([]);
    case "GetMyPeriodCardRecords":
      return env([]);
    case "GetNewMyEmerdList":
    case "GetMyEmerdList": {
      if (!phone) return env({ list: [], pageNo: 1, totalPage: 0, totalCount: 0 });
      const pageNo = Number(body?.pageNo || 1);
      const pageSize = Number(body?.pageSize || 10);
      const code = body?.gameCode ? String(body.gameCode) : null;
      return env(await orderPage(phone, code, pageNo, pageSize));
    }
    // ---------- reward centre ("Bonus details") ----------
    case "GetRewardCenterList": {
      const items: any[] = [];
      const push = (id: string, at: string, type: number, title: string, desc: string, amount: number) =>
        items.push({
          activityId: Math.abs(hashStr(id)),
          recordType: 0,
          rewardType: type,
          receiveTaskId: null,
          rewardName: title,
          title,
          desc,
          remark: desc,
          createTime: fmtTime(new Date(at)),
          receiveTime: fmtTime(new Date(at)),
          receiveState: 1,
          state: 1,
          stateName: "Claimed",
          amount,
          rewardAmount: Number(amount).toFixed(2),
          bonusAmount: Number(amount).toFixed(2),
          expiredTime: "",
          integral: 0,
          vipLevel: 0,
          vipRewardType: 0
        });
      if (phone) {
        const deps = await depositRows(phone);
        for (const d of deps.slice(-50))
          push("dep#" + d.id, d.created_at, 10, "Deposit", "Wallet top-up", Number(d.amount));
        const { data: rb } = await sb
          .from("g21_referral_bonus")
          .select("id, amount, created_at, referred")
          .or(`referrer.eq.${phone},referred.eq.${phone}`);
        for (const r of (rb || []) as any[])
          push("ref#" + r.id, r.created_at, 20, "Invitation bonus", "Friend deposit reward", Number(r.amount));
        const { data: wp } = await sb
          .from("g21_wheel_prizes")
          .select("id, amount, created_at")
          .eq("phone", phone);
        for (const w of (wp || []) as any[])
          push("wheel#" + w.id, w.created_at, 119, "Invite Wheel", "Wheel prize", Number(w.amount));
        const { data: tp } = await sb
          .from("g21_turntable_prizes")
          .select("id, amount, created_at")
          .eq("phone", phone);
        for (const w of (tp || []) as any[])
          push("tt#" + w.id, w.created_at, 130, "Turntable", "Wheel prize", Number(w.amount));
        const { data: sn } = await sb
          .from("g21_signins")
          .select("phone, day, amount, created_at")
          .eq("phone", phone);
        for (const s of (sn || []) as any[])
          push("sign#" + s.day, s.created_at, 7, "Attendance bonus", "Daily check-in", Number(s.amount));
        const { data: tc } = await sb
          .from("g21_task_claims")
          .select("task_id, amount, created_at")
          .eq("phone", phone);
        for (const t of (tc || []) as any[])
          push("task#" + t.task_id, t.created_at, 20, "Invitation bonus", "Invitation task reward", Number(t.amount));
        const { data: gc } = await sb
          .from("g21_gift_claims")
          .select("kind, ref, amount, created_at")
          .eq("phone", phone);
        for (const g of (gc || []) as any[])
          if (g.kind !== "signin-tier")
            push("gift#" + g.kind + g.ref, g.created_at, 3, "Gift", "Gift reward", Number(g.amount));
      }
      // things that are really waiting to be collected, so the "to be collected"
      // tab shows them instead of "No data"
      if (phone) {
        const me = await getUser(phone);
        const cl = await claimableSummary(phone, me.referralCode);
        const pending = (id: string, type: number, title: string, amount: number, extra: any) =>
          items.push({
            activityId: Math.abs(hashStr(id)),
            recordType: 1,
            rewardType: type,
            receiveTaskId: extra.taskId ?? null,
            rewardName: title,
            title,
            desc: "",
            remark: "",
            createTime: fmtTime(new Date()),
            receiveTime: "",
            receiveState: 0,
            state: 0,
            stateName: "To be collected",
            amount,
            rewardAmount: Number(amount).toFixed(2),
            bonusAmount: Number(amount).toFixed(2),
            expiredTime: "",
            integral: 0,
            vipLevel: extra.vipLevel || 0,
            vipRewardType: extra.vipRewardType || 0
          });
        for (const t of cl.tasks) pending("task#" + t.taskID, 20, "Invitation bonus", t.taskAmount, { taskId: t.taskID });
        for (const lv of cl.vipReady)
          pending("vip#" + lv, 29, "VIP" + lv + " reward", lv * 10, {
            taskId: lv * 100,
            vipLevel: lv,
            vipRewardType: 1
          });
        if (cl.firstReady)
          pending("first#deposit", 116, "First deposit bonus", cl.firstBonus, { taskId: "first" });
        for (const p of cl.packs)
          pending("pack#" + p.id, 116, "New member gift", p.amount, { taskId: p.id });
      }
      items.sort((a, b) => String(b.createTime).localeCompare(String(a.createTime)));
      const wantState = body?.receiveState === undefined || body?.receiveState === null ? 3 : Number(body.receiveState);
      const wantType = body?.rewardType === undefined || body?.rewardType === null ? null : Number(body.rewardType);
      const wantDate = String(body?.date || "");
      let list = items;
      if (wantState !== 3) list = list.filter((i) => Number(i.receiveState) === wantState);
      if (wantType) list = list.filter((i) => Number(i.rewardType) === wantType);
      if (wantDate) list = list.filter((i) => String(i.createTime).slice(0, 10) === wantDate.slice(0, 10));
      const pageNo = Number(body?.pageNo || 1);
      const pageSize = Number(body?.pageSize || 20);
      const total = list.length;
      return env({
        list: list.slice((pageNo - 1) * pageSize, pageNo * pageSize),
        pageNo,
        totalPage: Math.max(1, Math.ceil(total / pageSize)),
        totalCount: total
      });
    }
    // ---------- new member gift pack ----------
    case "GetGiftPackUserRewardRecord": {
      const me = phone ? await getUser(phone) : null;
      const deps = phone ? await depositTotals(phone) : { total: 0, count: 0, first: 0, firstAt: null, todaySum: 0 };
      const firstAmount = Number(deps.first || 0);
      const bonus = Math.min(FIRST_DEPOSIT_MAX, Math.round((firstAmount * FIRST_DEPOSIT_RATE) / 100));
      const { data: taken } = phone
        ? await sb.from("g21_gift_claims").select("ref").eq("phone", phone).eq("kind", "first-deposit")
        : { data: [] as any[] };
      const claimed = !!(taken && taken.length);
      const start = deps.firstAt ? new Date(deps.firstAt) : new Date();
      const deadline = new Date(start.getTime() + FIRST_DEPOSIT_HOURS * 3600000);
      const hasDeposit = deps.first > 0;
      return env({
        firstDepositConfig: {
          activityStartDate: "2026-10-27 06:51:53",
          firstDeposiSendBonust: FIRST_DEPOSIT_RATE,
          bonusLimit: FIRST_DEPOSIT_MAX,
          isAutomaticDistribution: true,
          // 4 = not applied yet (shows the Apply button), 1 = in application
          // with a pending record, 2 = applied + received
          rewardState: claimed ? 2 : hasDeposit ? 1 : 4,
          firstDepositTimeLiness: FIRST_DEPOSIT_HOURS,
          firstDepositTime: deps.firstAt ? fmtTime(new Date(deps.firstAt)) : "",
          expireTime: fmtTime(deadline),
          bonusAmount: bonus,
          rewardAmount: bonus.toFixed(2)
        },
        // the rules table ("New Member Play Game"): rows of
        // {registerDays, grandTotalDeposit, configAwardList:[{totalValidBet, giveAwayBonus}]}
        giftPackConfigAwardList: [
          {
            registerDays: 1,
            grandTotalDeposit: 0,
            configAwardList: [
              { totalValidBet: 100, giveAwayBonus: 10 },
              { totalValidBet: 500, giveAwayBonus: 30 },
              { totalValidBet: 2000, giveAwayBonus: 120 }
            ]
          }
        ],
        // the "First gift" card: while the first deposit is pending an
        // unclaimed record (state 3) carries the Receive button; after the
        // claim it shows as received (state 4)
        newUserRewardRecordList: hasDeposit
          ? [
              {
                id: "first",
                registerDays: 1,
                actualGrandTotalDeposit: deps.first,
                actualTotalValidBet: 0,
                giveAwayBonus: bonus,
                bonusAmount: bonus.toFixed(2),
                awardName: "First deposit bonus",
                createTime: fmtTime(new Date()),
                state: claimed ? 4 : 3,
                operateState: 0
              }
            ]
          : []
      });
    }
    case "ApplyReceiveGiftPackUserReward": {
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const optType = Number(body?.optType || 1);
      const deps = await depositTotals(phone);
      if (optType === 1 || optType === 2) {
        const bonus = Math.min(FIRST_DEPOSIT_MAX, Math.round((Number(deps.first) * FIRST_DEPOSIT_RATE) / 100));
        if (bonus <= 0) return { code: 1, msg: "Deposit first to unlock this bonus", data: null };
        const res: any = await sb.rpc("g21_gift_claim", {
          p_phone: phone,
          p_kind: "first-deposit",
          p_ref: "first",
          p_amount: bonus
        });
        if (!res.data?.ok) return { code: 1, msg: "Already received", data: null };
        return env({ amount: bonus, balance: res.data?.balance });
      }
      const orderId = String(body?.orderId || "");
      const tier = [
        { id: "pack-1", need: 100, amount: 10 },
        { id: "pack-2", need: 500, amount: 30 },
        { id: "pack-3", need: 2000, amount: 120 }
      ].find((t) => t.id === orderId);
      if (!tier) return { code: 1, msg: "Gift not found", data: null };
      if (deps.total < tier.need) return { code: 1, msg: "Deposit requirement not met", data: null };
      const res: any = await sb.rpc("g21_gift_claim", {
        p_phone: phone,
        p_kind: "gift-pack",
        p_ref: tier.id,
        p_amount: tier.amount
      });
      if (!res.data?.ok) return { code: 1, msg: "Already received", data: null };
      return env({ amount: tier.amount, balance: res.data?.balance });
    }
    case "GetNewbieGiftPackage": {
      // main hides the pack entirely once the player has ever deposited
      if (phone) {
        const me = await getUser(phone);
        if (Number((me as any)?.totalRecharge || 0) > 0) return env(null);
      }
      return env(phone ? await newbiePack(phone) : { ...(await newbiePack(null)), status: 0 });
    }
    // ---------- gift code page ("RedeemGift") ----------
    case "GetRedpagePageList": {
      if (!phone) return env({ list: [], pageNo: 1, totalPage: 0, totalCount: 0 });
      // every claim is its own row, so a multi-claim code still gives one
      // history line per player (with the code that was used)
      const { data } = await sb
        .from("g21_gift_code_claims")
        .select("id, code, amount, created_at")
        .eq("phone", phone)
        .order("id", { ascending: false });
      const list = ((data || []) as any[]).map((r: any) => {
        const at = fmtTime(new Date(r.created_at));
        return {
          redpageId: Number(r.id),
          redId: Number(r.id),
          redpageCode: r.code,
          code: r.code,
          amount: Number(r.amount),
          rewardAmount: Number(r.amount).toFixed(2),
          rewardType: 1,
          receiveTime: at,
          createTime: at,
          state: 1
        };
      });
      return env({ list, pageNo: 1, totalPage: 1, totalCount: list.length });
    }
    case "ConversionRedpage": {
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const code = String(body?.code ?? body?.redpageCode ?? body?.giftCode ?? "").trim();
      if (!code) return { code: 1, msg: "Please enter the redemption code", msgCode: 230, data: null };
      const res: any = await sb.rpc("g21_redeem_gift_code", { p_phone: phone, p_code: code });
      const out: any = res?.data || {};
      // the player page shows its i18n text for `code<msgCode>`, so every
      // refusal has to carry one of the gift-code codes (1007 expired/invalid,
      // 1055 already used, 1056 deposit requirement not met)
      if (!out?.ok) {
        const why = String(out?.error || "");
        if (why === "recharge")
          return {
            code: 1,
            msg:
              "Deposit \u20b9" +
              Number(out?.required || 0).toFixed(0) +
              " or more to use this gift code",
            msgCode: 1056,
            data: null
          };
        if (why === "used")
          return { code: 1, msg: "You have already used this gift code", msgCode: 1055, data: null };
        return { code: 1, msg: "This gift code is invalid or has expired", msgCode: 1007, data: null };
      }
      return env({ amount: out.amount, balance: out.balance });
    }
    // ---------- super jackpot ----------
    case "GetGrandAwardPageList":
    case "GetHomeGrandAwardPageList": {
      const pageNo = Number(body?.pageNo || 1);
      // the jackpot only drops on slots wins, and there are none on this account
      return env({ list: [], pageNo, totalPage: 0, totalCount: 0 });
    }
    case "GetGrandAwardConfigList":
      // this endpoint is aliased to "GetReWordConfigList" and its payload is the
      // table itself; an object here renders its values as rows and crashes
      return env([
        { id: 16, multipleName: "10-19.9", betAmountName: "30-99999", awardAmount: 35, sort: 50 },
        { id: 17, multipleName: "20-29.9", betAmountName: "30-99999", awardAmount: 70, sort: 49 },
        { id: 18, multipleName: "30-39.9", betAmountName: "30-99999", awardAmount: 140, sort: 48 },
        { id: 19, multipleName: "40-59.9", betAmountName: "30-99999", awardAmount: 210, sort: 46 },
        { id: 20, multipleName: "60-999999", betAmountName: "30-99999", awardAmount: 300, sort: 44 }
      ]);
    case "GetReWordConfigList":
      return env({
        // the rule table renders these as "10X-19.9X" and "₹30-99999" cells
        ruleList: [
          { id: 16, multipleName: "10-19.9", betAmountName: "30-99999", awardAmount: 35, sort: 50 },
          { id: 17, multipleName: "20-29.9", betAmountName: "30-99999", awardAmount: 70, sort: 49 },
          { id: 18, multipleName: "30-39.9", betAmountName: "30-99999", awardAmount: 140, sort: 48 },
          { id: 19, multipleName: "40-59.9", betAmountName: "30-99999", awardAmount: 210, sort: 46 },
          { id: 20, multipleName: "60-999999", betAmountName: "30-99999", awardAmount: 300, sort: 44 }
        ],
        minMultiple: 10,
        maxMultiple: 999999
      });
    case "GetPromotionRecord": {
      const empty = { list: [], pageNo: 1, totalPage: 1, totalCount: 0 };
      if (!phone) return env(empty);
      const me = await getUser(phone);
      const code = me.referralCode || "";
      const pn = Number(body?.pageNo || 1);
      const ps = Number(body?.pageSize || 10);
      const lv = Number(body?.level || body?.lv || 1);
      const { from, to } = istRange(body);
      let pool: any[] = [];
      if (lv >= 2) {
        const dl = await downlineOf(phone, code);
        const phones = Array.from(dl.keys()).slice(0, 1000);
        if (phones.length) {
          const q = await sb.from("g21_users").select("phone, nickname, uid, created_at").in("phone", phones);
          pool = (q.data || []) as any[];
        }
      } else {
        const q = await sb.from("g21_users").select("phone, nickname, uid, created_at").or(directFilter(phone, code));
        pool = (q.data || []) as any[];
      }
      pool = pool.filter((u: any) => {
        const t = new Date(u.created_at).getTime();
        return t >= from.getTime() && t <= to.getTime();
      });
      pool.sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      const total = pool.length;
      const list = pool.slice((pn - 1) * ps, pn * ps).map((u: any) => ({
        bindUserName: u.nickname || u.phone,
        bindUserID: u.uid || u.phone,
        bindTime: fmtTime(new Date(u.created_at)),
        level: lv
      }));
      return env({ list, pageNo: pn, totalPage: Math.max(1, Math.ceil(total / ps)), totalCount: total });
    }
    case "GetPartnerRewards": {
      const me = phone ? await getUser(phone) : null;
      const code = me?.referralCode || (phone ? randomInviteCode() : "");
      const friends = phone ? await invitedFriends(phone, code) : [];
      const depositors = (friends as any[]).filter((f) => Number(f.total_recharge || 0) > 0);
      return env({
        configAmount: depositors.reduce((s, f) => s + Number(f.total_recharge || 0), 0),
        effectiveQuantity: depositors.length,
        invitationCode: code,
        numberOfInvitations: friends.length,
        totalAmount: depositors.reduce((s, f) => s + Number(f.total_recharge || 0), 0) / 100,
        days: 0,
        items: []
      });
    }
    case "GetPartnerRewardsDeatilList": {
      const empty = { list: [], pageNo: 1, totalPage: 1, totalCount: 0 };
      if (!phone) return env(empty);
      const me = await getUser(phone);
      const code = me.referralCode || randomInviteCode();
      const pn = Number(body?.pageNo || 1);
      const ps = Number(body?.pageSize || 10);
      const { data, count } = await sb
        .from("g21_users")
        .select("phone, nickname, uid, created_at", { count: "exact" })
        .or(`referred_by.eq.${phone},referred_by.eq.${code}`)
        .order("created_at", { ascending: false })
        .range((pn - 1) * ps, pn * ps - 1);
      const list = ((data || []) as any[]).map((u) => ({
        nickName: u.nickname || u.phone,
        uid: u.uid || u.phone,
        userID: u.uid || u.phone,
        bindTime: fmtTime(new Date(u.created_at)),
        amount: 0,
        state: 0
      }));
      return env({
        list,
        pageNo: pn,
        totalPage: Math.max(1, Math.ceil((count || 0) / ps)),
        totalCount: count || 0
      });
    }
    case "GetUrlAddress": {
      const me = phone ? await getUser(phone) : null;
      const code = me?.referralCode || (phone ? randomInviteCode() : "");
      return env({ url: SITE + "/#/register?r_code=" + code, code });
    }
    // ---------- install page (/installApp) ----------
    case "HomePwaSettingPageInfo": {
      // the install page renders a store card from this payload and copies the
      // recommended jump domain; appPics is a comma-joined screenshot list
      return env({
        id: 1,
        logo: "",
        icon: "",
        appName: "21 Clubs",
        appIntroduction:
          "The best online lottery experience. WinGo, K3, 5D and more, with instant results and fast withdrawals.",
        score: "4.8",
        scoreCount: "12680",
        downloadCount: "50000+",
        aboutApp: "",
        appPics:
          SITE + "/assets/png/poster-B40G_Owe.png," + SITE + "/assets/png/bg1-BvUTV3N6.png",
        pwaJumpDomainList: [{ isRecommended: true, jumpDomain: SITE, apkUrl: "" }]
      });
    }
    case "GetPwaDomainList":
      // the client base64-decodes each entry and only then checks for a scheme
      // ("r.startsWith is not a function" when a bare object is returned)
      return env([btoa(SITE)]);
    case "ReceiveAllGrandAward":
      return env({ type: -1, orderCount: 0, totalReceiveAmount: 0 });
    case "ReceiveGrandAward":
      return { code: 1, msg: "No jackpot reward to receive", data: null };
    // ---------- money wheel ("Wheel Spin") ----------
    case "GetTurnTableInfo": {
      // main site's disk, segment for segment: the iPhone prize is display-only
      // (odds 0 — moneyWheelPrize never returns it) and every cash amount and
      // picture comes straight from main's rewardList, hotlinked from their CDN
      return env({
        rewardList: [
          { rewardType: 2, rewardSetting: "IPHONE 17", prizePicturesUrl: "https://ossimg.91admin123admin.com/91club/other/turntable_202509292238216bgd.png" },
          { rewardType: 1, rewardSetting: "28", prizePicturesUrl: "https://ossimg.91admin123admin.com/91club/other/turntable_202408201804588nqn.png" },
          { rewardType: 1, rewardSetting: "58", prizePicturesUrl: "https://ossimg.91admin123admin.com/91club/other/turntable_20240820180501u9n5.png" },
          { rewardType: 1, rewardSetting: "88", prizePicturesUrl: "https://ossimg.91admin123admin.com/91club/other/turntable_20240820180504nlcg.png" },
          { rewardType: 1, rewardSetting: "128", prizePicturesUrl: "https://ossimg.91admin123admin.com/91club/other/turntable_20240820180506i7lf.png" },
          { rewardType: 1, rewardSetting: "588", prizePicturesUrl: "https://ossimg.91admin123admin.com/91club/other/turntable_20240820180509md7l.png" },
          { rewardType: 1, rewardSetting: "2000", prizePicturesUrl: "https://ossimg.91admin123admin.com/91club/other/turntable_20240820180512pis2.png" },
          { rewardType: 1, rewardSetting: "10", prizePicturesUrl: "https://ossimg.91admin123admin.com/91club/other/turntable_20240907164830ltpf.png" }
        ],
        // main shows the deposit tasks top-down (highest threshold first)
        taskList: [...TURN_TASKS].reverse(),
        vipRating: "0,1,2,3,4,5,6,7,8,9,10",
        memberGroup: "0,1",
        bindingType: 1
      });
    }
    case "GetTurnTableUserRotateNum": {
      const s = await moneyWheelSpins(phone);
      return env({
        userId: phone ? 888888 + (hashStr(phone) % 100000) : 0,
        date: new Date().toISOString().slice(0, 10) + " 00:00:00",
        sumRotateNum: s.earned,
        surplusRotateNum: s.surplus
      });
    }
    case "GetNowdayRechargeAmount": {
      if (!phone) return env(0);
      const d = await depositTotals(phone);
      return env(d.todaySum);
    }
    case "GetTurnTableRecord": {
      if (!phone) return env({ list: [], pageNo: 1, totalPage: 0, totalCount: 0 });
      const pageNo = Number(body?.pageNo || 1);
      const pageSize = Number(body?.pageSize || 10);
      const { data, count } = await sb
        .from("g21_turntable_prizes")
        .select("amount, created_at", { count: "exact" })
        .eq("phone", phone)
        .order("id", { ascending: false })
        .range((pageNo - 1) * pageSize, pageNo * pageSize - 1);
      // the history table reads drawTime ("Spin time"), rewardType ("Reward
      // type") and, for cash, rewardAmount ("prize")
      const list = ((data || []) as any[]).map((r: any) => ({
        rewardType: 1,
        rewardSetting: Number(r.amount).toFixed(2),
        rewardAmount: Number(r.amount),
        amount: Number(r.amount),
        drawTime: fmtTime(new Date(r.created_at)),
        createTime: fmtTime(new Date(r.created_at))
      }));
      const total = count || 0;
      return env({ list, pageNo, totalPage: Math.max(1, Math.ceil(total / pageSize)), totalCount: total });
    }
    case "TurnTableDraw": {
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const me = await getUser(phone);
      const meId = String((me as any).referralCode || phone);
      const prize = await moneyWheelPrize(hashStr(meId + "#" + Date.now()));
      const res: any = await sb.rpc("g21_turntable_draw", { p_phone: phone, p_prize: prize });
      if (!res.data?.ok)
        return {
          code: 1,
          msgCode: 905,
          // the client shows its own "No free spins" hint when the counter is
          // zero, so this text only surfaces as a toast when a spin was spent
          msg: "No spins left. Deposit ₹500 today to earn spins",
          data: { bindingType: 0, surplusRotateNum: 0 }
        };
      return env({
        rewardType: 1,
        rewardSetting: String(prize),
        prizeAmount: prize,
        surplusRotateNum: Number(res.data?.surplus || 0),
        balance: Number(res.data?.balance || 0),
        createTime: fmtTime(new Date())
      });
    }
    // ---------- vip ----------
    case "GetVipUsers":
      if (!phone) return { code: 4, msg: "token expired", data: null };
      return env(await vipUser(phone));
    case "GetListVipLevel": {
      // main rejects a missing/non-positive level with its exact error
      const lv = Number(body?.vipLevel);
      if (!(lv > 0))
        // main's error object carries no data field at all
        return { code: 7, msg: "VipLevel Parameter value must be greater than 0" };
      return env(vipWeal(lv));
    }
    case "GetAllVipLevelList":
      // main serves the static per-level rebate table here (the swipable
      // ladder with the user's EXP lives on GetVipUserLevelDetail)
      return env(vipRebateTable());
    case "GetVipUserLevelDetail": {
      const st = phone ? await vipState(phone) : { exp: 0, monthly: 0, level: 0, deducted: 0, events: [] };
      return env(vipLadder(st.exp, st.monthly));
    }
    case "GetListVipUserRewards": {
      const me = phone ? await getUser(phone) : null;
      const st = phone ? await vipState(phone, me) : { exp: 0, level: 0, monthly: 0, deducted: 0, events: [] };
      const cur = st.level;
      const lv = Number(body?.vipLevel) || cur;
      const { data: taken } = phone
        ? await sb.from("g21_gift_claims").select("ref, created_at").eq("phone", phone).eq("kind", "vip")
        : { data: [] as any[] };
      const got = new Set(((taken || []) as any[]).map((t: any) => String(t.ref)));
      const monthDone = vipMonthlyClaimed((taken || []) as any[]);
      // main-site shape: 5 rows, claimable cash rows (1,2) for the requested level,
      // rate rows (3,4,5) not claimable
      return env([
        {
          id: got.has(lv + ":1") ? lv * 100001 : 0,
          rewardType: 1,
          integral: 0,
          balance: vipUpGift(lv),
          status: got.has(lv + ":1") ? 2 : lv === cur ? 1 : 0,
          rate: 0.0,
          vipLevel: null
        },
        {
          id: monthDone.has(lv) ? lv * 100002 : 0,
          rewardType: 2,
          integral: 0,
          balance: vipMonthly(lv),
          status: monthDone.has(lv) ? 2 : lv === cur ? 1 : 0,
          rate: 0.0,
          vipLevel: null
        },
        { id: 0, rewardType: 3, integral: 0, balance: 0, status: 0, rate: 0.0, vipLevel: null },
        { id: 0, rewardType: 4, integral: 0, balance: 0, status: 0, rate: 0.0, vipLevel: null },
        { id: 0, rewardType: 5, integral: 0, balance: 0, status: 0, rate: 0.1, vipLevel: null }
      ]);
    }
    case "AddReceiveAward": {
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const vipLevel = Number(body?.vipLevel || 0);
      const rewardType = Number(body?.rewardType || 0);
      const me = await getUser(phone);
      const st = await vipState(phone, me);
      const cur = st.level;
      if (vipLevel > cur) return { code: 1, msg: "VIP level not reached yet", data: null };
      // one level, one set of rewards: a VIP 2 account can claim VIP 2 only,
      // never the lower levels it has already outgrown
      if (vipLevel !== cur)
        return {
          code: 1,
          msg: "You can only claim the rewards of your current VIP level (VIP " + cur + ")",
          data: null
        };
      if (rewardType !== 1 && rewardType !== 2) return { code: 1, msg: "This reward is automatic", data: null };
      if (rewardType === 2) {
        const { data: vipTaken } = await sb
          .from("g21_gift_claims")
          .select("ref, created_at")
          .eq("phone", phone)
          .eq("kind", "vip");
        if (vipMonthlyClaimed((vipTaken || []) as any[]).has(vipLevel))
          return { code: 1, msg: "Already received", data: null };
      }
      const cash = rewardType === 1 ? vipUpGift(vipLevel) : vipMonthly(vipLevel);
      const res: any = await sb.rpc("g21_gift_claim", {
        p_phone: phone,
        p_kind: "vip",
        p_ref: rewardType === 2 ? vipMonthlyRef(vipLevel) : vipLevel + ":1",
        p_amount: cash
      });
      if (!res.data?.ok) return { code: 1, msg: "Already received", data: null };
      return env({ balance: cash, integral: 0 });
    }
    case "GetPageListVipUserRecord": {
      if (!phone) return env({ list: [], pageNo: 1, totalPage: 0, totalCount: 0 });
      const pageNo = Math.max(1, Number(body?.pageNo || 1));
      const pageSize = Math.min(50, Math.max(1, Number(body?.pageSize || 10)));
      const me = await getUser(phone);
      // one journal over the bets gives the level-ups, the monthly maintenance
      // rows and the current EXP after any deductions
      const orders = await vipOrderRows(phone);
      const journal = vipJournal(orders, Number((me as any)?.totalBet || 0));
      await settleVipDeductions(phone, journal.deducted);
      const { data: gifts } = await sb
        .from("g21_gift_claims")
        .select("kind, ref, amount, created_at")
        .eq("phone", phone)
        .eq("kind", "vip");
      type VipRecord = {
        at: number;
        type: number;
        remark: string;
        awardAmount: number;
        bonusPoints: number;
        experience: number;
      };
      const items: VipRecord[] = [];
      // claimed level-up / monthly rewards
      for (const r of (gifts || []) as any[]) {
        const parts = String(r.ref || "").split(":");
        const type = Number(parts[1]) || 1;
        items.push({
          at: new Date(r.created_at).getTime(),
          type: type === 2 ? 2 : 1,
          remark: String(parts[0] || ""),
          awardAmount: Number(r.amount || 0),
          bonusPoints: 0,
          experience: 0
        });
      }
      // level ups, monthly maintenance, downgrades
      for (const e of journal.events)
        items.push({
          at: e.at,
          type: e.type,
          remark: e.remark,
          awardAmount: 0,
          bonusPoints: 0,
          experience: e.experience
        });
      // every bet's EXP, the way the main site lists "Betting EXP"
      for (const o of orders) {
        const at = new Date(o.created_at).getTime();
        const exp = Math.round(Number(o.amount || 0) * Number(o.multiple || 1));
        if (!Number.isFinite(at) || exp <= 0) continue;
        items.push({ at, type: 6, remark: "", awardAmount: 0, bonusPoints: 0, experience: exp });
      }
      items.sort((a, b) => b.at - a.at);
      const totalCount = items.length;
      const slice = items.slice((pageNo - 1) * pageSize, pageNo * pageSize);
      const list = slice.map((e, i) => {
        const id = Math.abs(hashStr("vip:" + e.type + ":" + e.at + ":" + i));
        return {
          id,
          orderNo: "VIP" + String(id).padStart(14, "0"),
          type: e.type,
          typeStr: e.type === 2 ? "Monthly reward" : e.type === 1 ? "Level up rewards" : "",
          remark: e.remark,
          createTime: fmtTime(new Date(e.at)),
          awardAmount: e.awardAmount,
          bonusPoints: e.bonusPoints,
          experience: e.experience
        };
      });
      return env({
        list,
        pageNo,
        totalPage: Math.max(1, Math.ceil(totalCount / pageSize)),
        totalCount
      });
    }
    // ---------- bet history page ----------
    case "GetRecordPage": {
      if (!phone) return env({ list: [], pageNo: 1, totalPage: 1, totalCount: 0 });
      const pageNo = Number(body?.pageNo || 1);
      const pageSize = Number(body?.pageSize || 10);
      return env(
        await orderPage(phone, body?.gameCode ? String(body.gameCode) : null, pageNo, pageSize)
      );
    }
    // ---------- agency rebate ladder ----------
    case "GetTotalRebateRules":
      return env(
        Array.from({ length: 11 }, (_, lv) => ({
          lv,
          lvCount: lv === 0 ? 0 : Math.round(5 * Math.pow(lv, 2)),
          rechargeAmount: lv === 0 ? 0 : 100000 * Math.pow(2, lv - 1),
          lotteryAmount: lv === 0 ? 0 : 500000 * Math.pow(2, lv - 1)
        })).map((r, i) => ({ ...r, remark: i + " Agent" }))
      );
    default: {
      const st = await getStatic(m);
      if (st) return st;
      switch (m) {
        // XoSo (Vietnam lottery) screens read their tab tree from these; without
        // the shape the record pages throw while parsing sessionStorage
        case "GetDayIssueNolist":
        case "GetFXosoIssueNoList":
          return env([
            {
              day: "Today",
              areInfos: [
                {
                  areId: 1,
                  areNameCode: 1,
                  areIssueNos: [{ code: "20261124", type: 2, nameCode: 1 }]
                }
              ]
            }
          ]);
        case "GetXosoGameBaseData":
        case "GetFXosoGameBaseData":
          return env({
            categorys: [{ value: 1, nameCode: 1 }],
            ares: [{ value: 1, nameCode: 1 }]
          });
        case "GetXosoUserRecord":
        case "GetFXosoRecordPageList":
        case "GetFXosoResultPageList":
        case "GetXosoResult":
        case "GetFXosoResult":
        case "GetXosoAreGamePlay":
        case "GetFXosoAreaPlay":
        case "GetXosoAreaPlayOdd":
        case "GetFXosoAreaPlayOdd":
        case "GetCodeWashRecordList":
          return env({ list: [], pageNo: 1, totalPage: 1, totalCount: 0 });
        case "GetC2CCancelReason":
          // the cancel sheet spreads this straight into its radio list
          return env([
            { id: 1, reasonText: "I paid but the order is still pending" },
            { id: 2, reasonText: "I do not want to pay any more" },
            { id: 3, reasonText: "The transfer failed" },
            { id: 4, reasonText: "Other" }
          ]);
        case "GetCurrentActivityLevel1People":
          return env({ data: [], totalPage: 1, totalCount: 0 });
        case "GetSitePopMsgList":
        case "GetMessageList":
        case "GetCurrentCoupon":
        case "GetCurrentUnReceivedCoupon":
        case "GetTaskList":
        case "GetTreasureChestPopupItems":
        case "GetGrandAwardConfigList":
        case "GetAppDownloadConfigList":
        case "GetTotalRebateRules":
        case "GetNewMyEmerdList":
          return env([]);
        // the point mall reads its tabs from `data.productTypeList` on this
        // endpoint; an array here leaves the tab list undefined and the view
        // crashes on `.map` before anything renders
        case "GetBannerTypeList":
          return env({
            productTypeList: [{ typeID: "1", typeName: "Gift" }],
            list: [],
            pageNo: 1,
            totalPage: 1,
            totalCount: 0
          });
        case "GetProductList":
          return env({
            productTypeList: [{ typeID: "1", typeName: "Gift" }],
            list: [],
            pageNo: 1,
            totalPage: 1,
            totalCount: 0
          });
        case "GetProductOrderList":
        case "GetPointsLotteryList":
        case "GetPointsLotteryOrderList":
        case "GetIntegralLogList":
        case "GetChampionTaskList":
          return env({ list: [], pageNo: 1, totalPage: 1, totalCount: 0 });
        case "GetProductRules":
          return env([]);
        case "GetNewbieGiftPackage":
          return env(phone ? await newbiePack(phone) : { ...(await newbiePack(null)), status: 0 });
        case "GetWealthState":
          return env(
            phone
              ? await safeState(phone)
              : {
                  state: "0",
                  safeAmount: 0,
                  dayShareRate: SAFE_DAY_RATE,
                  shareTime: "30",
                  isOpenNewSetting: "0"
                }
          );
        case "GetSafeInfo":
          return env(
            phone ? await safeState(phone) : { safeAmount: 0, safeLogList: [], dayShareRate: SAFE_DAY_RATE }
          );
        case "GetSafeAmount": {
          const s = phone ? await safeState(phone) : { safeAmount: 0 };
          return env({ balance: s.safeAmount, dayShareRate: SAFE_DAY_RATE, safeEarnings: 0 });
        }
        case "GetSafeUserAmount": {
          const s = phone ? await safeState(phone) : { safeAmount: 0 };
          return env({ balance: s.safeAmount, safeAmount: s.safeAmount, amountOfCode: 0 });
        }
        case "GetSafeList":
          return env({ list: [], pageNo: 1, totalPage: 0, totalCount: 0 });
        case "GetSafeLogList":
          // this page reads list/extend* off the response root, not off data
          return {
            code: 0,
            msg: "Succeed",
            msgCode: 0,
            data: { list: [], pageNo: 1, totalPage: 0, totalCount: 0 },
            list: [],
            pageNo: 1,
            totalPage: 0,
            totalCount: 0,
            extend1: 0,
            extend2: 0,
            extend3: 0
          };
        case "GetWithdrawalTypes":
          // the channel menu: main's static shape (icons hotlinked from main CDN)
          return env({
            withdrawlist: withdrawChannelList(),
            isOpenSafeGuide: false,
            safeGuideContent: ""
          });
        case "GetWithdrawalsV":
          return env({ amount: phone ? Number((await getUser(phone)).amount || 0) : 0 });
        case "NewSetWithdrawal": {
          if (!phone) return { code: 4, msg: "token expired", data: null };
          // every channel, UPI (type 20) included, is a plain payout request now:
          // the desk reviews it and pays, and the sheet shows the same "request
          // successful, within 2 hours" dialog the bank card uses. The C2C
          // matching flow (newC2cWithdrawal) is kept only for orders in flight.
          return newWithdrawal(phone, body);
        }
        case "GetWithdrawLog":
        case "GetC2CWithdrawRecord": {
          if (!phone) return env({ list: [], pageNo: 1, totalPage: 1, totalCount: 0 });
          return env(
            await withdrawPage(phone, Number(body?.pageNo || 1), Number(body?.pageSize || 10), Number(body?.type || -1))
          );
        }
        case "SetWithdrawalBankCard":
          return phone
            ? await saveAccount(phone, "bank", body)
            : { code: 4, msg: "token expired", data: null };
        case "SetWithdrawalUsdt":
        case "SetWithdrawalUPI":
        case "SetWithdrawalCpf":
        case "SetWithdrawalPix":
          return phone
            ? await saveAccount(phone, m.toLowerCase(), body)
            : { code: 4, msg: "token expired", data: null };
        case "RequestAccountChange":
          return phone
            ? await requestAccountChange(phone, body)
            : { code: 4, msg: "token expired", data: null };
        case "getWithdrawals":
        case "GetWithdrawals": {
          // the page assigns this response straight to its withdrawals container
          if (!phone)
            return env({
              lastBandCarkName: "",
              withdrawalslist: [],
              withdrawalsrule: {
                arbWithdrawRecommand: null,
                amountofCode: 0,
                withdrawCount: WITHDRAW_DAILY_PER_CHANNEL,
                withdrawRemainingCount: WITHDRAW_DAILY_PER_CHANNEL,
                fee: 0,
                minPrice: withdrawLimitFor(1).min,
                maxPrice: withdrawLimitFor(1).max,
                uRate: 1,
                uGold: 0
              },
              arUpiRecommandBankList: null,
              needKycValidIsOpen: false,
              isUsdtBindFull: false,
              bindGuide: WITHDRAW_BIND_GUIDE,
              withdrawGuide: WITHDRAW_GUIDE
            });
          return env(
            await withdrawTypes(phone, Number(body?.withdrawid || body?.withdrawId || 0) || undefined)
          );
        }
        case "DeleteBankCard": {
          const id = Number(body?.bid || body?.id || 0);
          if (phone && id)
            await sb.from("g21_withdraw_accounts").delete().eq("phone", phone).eq("id", id);
          return env({ ok: true });
        }
        case "UrgeOrder":
          return env({ ok: true });
        case "GetSmallGameOrFishList":
          return env([]);
        case "GetCodeWashAmount":
          return env({
            codeWashAmount: 0,
            dayRebate: 0,
            totalRebate: 0,
            washRate: "0",
            washList: [],
            rebateAmount: 0
          });
        case "EmailVerifyCode": {
          const email = String(body?.email || "").trim().toLowerCase();
          if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email))
            return { code: 1, msg: "Enter a valid email address", data: null };
          return issueOtp("email", email, otpPurpose(body?.emailType, "register"));
        }
        case "EmailLoginCode": {
          const loginEmail = String(body?.email || "").trim().toLowerCase();
          if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(loginEmail))
            return { code: 1, msg: "Enter a valid email address", data: null };
          if (!(await findUserByAuthEmail(loginEmail)))
            return { code: 1, msg: "Account not found, please register", data: null };
          return issueOtp("email", loginEmail, "login");
        }
        case "BindEmail":
        case "VerifyEmailCode": {
          const email = String(body?.email || "").trim().toLowerCase();
          if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email))
            return { code: 1, msg: "Enter a valid email address", data: null };
          const purpose = otpPurpose(body?.emailType, "bind_email");
          const chk = await checkOtp(
            email,
            purpose,
            body?.vercode ?? body?.smsvcode ?? body?.code
          );
          if (!chk.ok) return { code: 1, msg: chk.msg, data: null };
          if (!phone) return env({ email, ok: true, bound: false });
          const other = await findUserByAuthEmail(email);
          if (other && other.phone !== phone)
            return { code: 1, msg: "That email is already used by another account", data: null };
          const { data: meRow } = await sb
            .from("g21_users")
            .select("auth_email, auth_user_id")
            .eq("phone", phone)
            .maybeSingle();
          const upd: any = { email };
          // an account made from a phone only carries the internal mailbox; moving it to
          // the real address is what makes email sign-in work later
          if (String((meRow as any)?.auth_email || "") === phoneEmail(phone)) {
            const uid = String((meRow as any)?.auth_user_id || "");
            if (uid) await sb.auth.admin.updateUserById(uid, { email, email_confirm: true });
            upd.auth_email = email;
          }
          await sb.from("g21_users").update(upd).eq("phone", phone);
          return env({ email, ok: true, bound: true });
        }
        case "SmsVerifyCode": {
          const ph = normPhone(body?.phone ?? body?.number ?? phone ?? "");
          if (ph.length < 8) return { code: 1, msg: "Phone number is invalid", data: null };
          // phone verification is off: no SMS code is issued any more. Signing up
          // and resetting a password both go through the e-mail address.
          return {
            code: 1,
            msg: "Phone codes are off for now, please use your email address",
            data: null
          };
        }
        case "VerifyPhoneCode": {
          const ph = normPhone(body?.phone ?? body?.number ?? "");
          if (ph.length < 8) return { code: 1, msg: "Phone number is invalid", data: null };
          const rawCode = String(body?.vercode ?? body?.smsvcode ?? body?.code ?? "").replace(
            /\D/g,
            ""
          );
          // the field is optional now: a blank code passes, a typed one still has to match
          if (!rawCode) return env({ ok: true, phone: ph });
          const purpose = otpPurpose(body?.codeType, "bind_phone");
          const chk = await checkOtp(ph, purpose, rawCode);
          if (!chk.ok) return { code: 1, msg: chk.msg, data: null };
          return env({ ok: true, phone: ph });
        }
        case "BindPhone": {
          if (!phone) return { code: 4, msg: "token expired", data: null };
          const next = normPhone(body?.phone ?? body?.number ?? "");
          if (next.length < 8) return { code: 1, msg: "Phone number is invalid", data: null };
          if (next === phone) return { code: 1, msg: "That is already your number", data: null };
          const purpose = otpPurpose(body?.codeType, "bind_phone");
          const rawCode = String(body?.vercode ?? body?.smsvcode ?? body?.code ?? "").replace(
            /\D/g,
            ""
          );
          if (rawCode) {
            const chk = await checkOtp(next, purpose, rawCode);
            if (!chk.ok) return { code: 1, msg: chk.msg, data: null };
          }
          const { data: taken } = await sb
            .from("g21_users")
            .select("phone")
            .eq("phone", next)
            .maybeSingle();
          if (taken) return { code: 1, msg: "That number is already registered", data: null };
          await movePhone(phone, next);
          return env({ ...(await loginData(next)), phone: next, changed: true });
        }
        case "OtpSend": {
          const channel = String(
            body?.channel || (isEmail(body?.target) ? "email" : "sms")
          ) as "sms" | "email";
          if (channel === "sms")
            return {
              code: 1,
              msg: "Phone codes are off for now, please use your email address",
              data: null
            };
          const target = String(body?.target || "").trim().toLowerCase();
          const purpose = String(body?.purpose || (phone ? "login" : "register"));
          if (!isEmail(target))
            return { code: 1, msg: "Enter a valid email address", data: null };
          const known = !!(await findUserByAuthEmail(target));
          if (purpose === "register" && known)
            return { code: 1, msg: "This account already exists, please log in", data: null };
          if (purpose !== "register" && !known)
            return { code: 1, msg: "Account not found, please register", data: null };
          return issueOtp("email", target, purpose);
        }
        case "GetTransactionsTypes":
          return env({
            typeList: Object.keys(TRANS_NAMES).map((k) => ({
              type: Number(k),
              typeNameCode: Number(k)
            }))
          });
        case "GetDateTimeScopeTypes": {
          const now = new Date();
          const istNow = new Date(now.getTime() + IST_OFFSET_MS);
          const dayStart = (d: Date) =>
            new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - IST_OFFSET_MS);
          const f = (d: Date) => fmtTime(d);
          const today = dayStart(istNow);
          const yesterday = new Date(today.getTime() - 86400000);
          const dow = (istNow.getUTCDay() + 6) % 7;
          const weekStart = new Date(today.getTime() - dow * 86400000);
          const lastWeekStart = new Date(weekStart.getTime() - 7 * 86400000);
          const monthStart = dayStart(new Date(Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), 1) - IST_OFFSET_MS));
          const lastMonthStart = dayStart(new Date(Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth() - 1, 1) - IST_OFFSET_MS));
          return env({
            typeList: [
              { type: 9101, typeNameCode: 9101, startTime: f(today), endTime: f(now) },
              {
                type: 9102,
                typeNameCode: 9102,
                startTime: f(yesterday),
                endTime: f(new Date(today.getTime() - 1000))
              },
              { type: 9103, typeNameCode: 9103, startTime: f(weekStart), endTime: f(now) },
              {
                type: 9104,
                typeNameCode: 9104,
                startTime: f(lastWeekStart),
                endTime: f(new Date(weekStart.getTime() - 1000))
              },
              { type: 9105, typeNameCode: 9105, startTime: f(monthStart), endTime: f(now) },
              {
                type: 9106,
                typeNameCode: 9106,
                startTime: f(lastMonthStart),
                endTime: f(new Date(monthStart.getTime() - 1000))
              }
            ]
          });
        }
        case "PromotionMytem": {
          const empty = { list: [], pageNo: 1, totalPage: 1, totalCount: 0 };
          if (!phone) return env(empty);
          const me = await getUser(phone);
          const code = me?.referralCode || "";
          const pn = Number(body?.pageNo || 1);
          const ps = Number(body?.pageSize || 10);
          const lvRaw = body?.lv;
          const lvIn = lvRaw === undefined || lvRaw === null || lvRaw === "" ? -1 : Number(lvRaw);
          const searchUid = String(body?.myTemId ?? "").trim();
          const { from, to } = istRange(body);
          let pool: any[] = [];
          if (lvIn === 1) {
            const q = await sb.from("g21_users").select("phone, nickname, uid, total_bet, created_at").or(directFilter(phone, code));
            pool = (q.data || []) as any[];
          } else {
            const dl = await downlineOf(phone, code);
            const phones = Array.from(dl.entries())
              .filter((e) => (lvIn === -1 ? true : e[1] === lvIn))
              .map((e) => e[0])
              .slice(0, 1000);
            if (phones.length) {
              const q = await sb.from("g21_users").select("phone, nickname, uid, total_bet, created_at").in("phone", phones);
              pool = (q.data || []) as any[];
            }
          }
          pool = pool.filter((u: any) => {
            const t = new Date(u.created_at).getTime();
            if (t < from.getTime() || t > to.getTime()) return false;
            if (searchUid) {
              const s = searchUid.toLowerCase();
              if (String(u.uid || "").indexOf(s) === -1 && String(u.phone).indexOf(s) === -1 &&
                  String(u.nickname || "").toLowerCase().indexOf(s) === -1)
                return false;
            }
            return true;
          });
          pool.sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
          const total = pool.length;
          const pageRows = pool.slice((pn - 1) * ps, pn * ps);
          const bonusByUser = new Map<string, number>();
          if (pageRows.length) {
            const bq = await sb
              .from("g21_referral_bonus")
              .select("referred, amount")
              .in("referred", pageRows.map((u: any) => String(u.phone)));
            for (const b of (bq.data || []) as any[])
              bonusByUser.set(String(b.referred), (bonusByUser.get(String(b.referred)) || 0) + Number(b.amount));
          }
          const list = pageRows.map((u: any) => ({
            userID: u.uid || u.phone,
            nickName: u.nickname || u.phone,
            lv: vipLevelFor(Number(u.total_bet || 0)),
            userState: 1,
            rebateAmount: bonusByUser.get(String(u.phone)) || 0,
            createTime: fmtTime(new Date(u.created_at))
          }));
          return env({ list, pageNo: pn, totalPage: Math.max(1, Math.ceil(total / ps)), totalCount: total });
        }
        case "GetTransactions": {
          if (!phone)
            return env({ list: [], pageNo: 1, totalPage: 1, totalCount: 0 });
          return env(
            await transactionPage(
              phone,
              Number(body?.type ?? -1),
              Number(body?.pageNo || 1),
              Number(body?.pageSize || 10)
            )
          );
        }
        case "TeamDayReport": {
          if (!phone) return env({ list: [], totalCount: 0, pageNo: 1, totalPage: 1 });
          return env(await teamDayReport(phone, body));
        }
                case "GetBankList": {
          // the USDT address form asks for the network list on this endpoint
          const wid = Number(body?.withdrawid || body?.withdrawID || body?.type || 0);
          if (wid === 3)
            return env({
              banklist: USDT_WITHDRAW_NETS.map((n) => ({
                bankID: n.bankID,
                bankName: n.bankName,
                bankLogo: "",
                bankCode: n.net,
                reserved: "1",
                ifscCode: "",
                img: ""
              }))
            });
          return env({
            banklist: MAIN_BANKS.map((b) => ({
              bankID: b.id,
              bankLogo: MAIN_BANK_LOGO,
              bankName: b.name,
              reserved: "1",
              ifscCode: b.ifsc,
              bankCode: String(b.id),
              img: ""
            }))
          });
        }
        case "GetMyChampionTaskList":
          return env({ list: [], pageNo: 1, totalPage: 0, totalCount: 0 });
        case "GameStatis": {
          const { from, to } = istRange(body);
          let rows: any[] = [];
          if (phone) {
            const q = await sb
              .from("g21_orders")
              .select("phone, game_code, amount, multiple, win_llose, created_at")
              .eq("phone", phone)
              .gte("created_at", from.toISOString())
              .lte("created_at", to.toISOString());
            rows = (q.data || []) as any[];
          }
          const byCat = new Map<string, { bet: number; win: number; count: number }>();
          for (const o of rows) {
            const cat = gameCategoryOf(o.game_code);
            const v = byCat.get(cat) || { bet: 0, win: 0, count: 0 };
            v.bet += Number(o.amount) * Number(o.multiple);
            v.win += Number(o.win_llose);
            v.count += 1;
            byCat.set(cat, v);
          }
          let bets = 0;
          let wins = 0;
          const gameStatis = Array.from(byCat.entries()).map(([cat, v]) => {
            bets += v.bet;
            wins += v.win;
            return { gameTypeName: GAME_NAME[cat] || cat, betAmount: v.bet, betCount: v.count, betWinLossAmount: v.win };
          });
          const stats = {
            gameStatis,
            sumBetAmount: bets,
            sumWinAmount: Math.max(0, wins),
            sumProfitAmount: wins,
            totalBetAmount: bets,
            totalWinAmount: Math.max(0, wins),
            betAmount: bets,
            winAmount: Math.max(0, wins),
            profitAmount: wins
          };
          // the page reads these names off the response root
          return { code: 0, msg: "Succeed", msgCode: 0, data: stats, ...stats };
        }
        case "SetSafeInto":
        case "SetSafeBack": {
          if (!phone) return { code: 4, msg: "token expired", data: null };
          return moveSafe(phone, Number(body?.amount || 0), m === "SetSafeInto" ? "in" : "back");
        }
        case "GetFirstRechargeList":
          return env(phone ? await firstRechargeList(phone) : []);
        case "ReceiveFirstRechargeReward": {
          if (!phone) return { code: 4, msg: "token expired", data: null };
          // the client sends {taskId} — fall back to the older field names
          const tierId = Number(body?.taskId ?? body?.id ?? body?.rechargeId ?? 0);
          if (!tierId) return { code: 1, msg: "Reward not found", data: null };
          return claimFirstRecharge(phone, tierId);
        }
        case "ApplyFirstCharge": {
          // first-deposit negative-profit application: the main site opens a
          // C2C ticket; here it just records intent, the bonus itself stays on
          // the first-recharge tiers
          if (!phone) return { code: 4, msg: "token expired", data: null };
          return env({ ok: true });
        }
        case "GetActiveSetting":
          return env(await activeSetting(phone));
        case "GetPeriodCardInfo":
          return env([]);
        case "GetGoogleVerify":
          return { code: 1, msg: "Google sign-in is not available on this site", data: null };
        case "GetSiteMessageList": {
          const pageNo = Number(body?.pageNo || 1);
          const pageSize = Number(body?.pageSize || 20);
          const { data } = await sb
            .from("g21_site_messages")
            .select("id, title, body, sort, created_at")
            .order("sort", { ascending: true })
            .order("id", { ascending: false })
            .range((pageNo - 1) * pageSize, pageNo * pageSize - 1);
          const list = ((data || []) as any[]).map((s: any) => ({
            id: s.id,
            sort: s.sort,
            title: s.title,
            siteMessage: s.body,
            addtime: fmtTime(new Date(s.created_at))
          }));
          return env({ list, pageNo, totalPage: 1, totalCount: list.length });
        }
        case "GetPointMallState":
          return env({ isOpen: "1" });
        case "GetPlayingGuide":
          return env({ playingGuide: PLAYING_GUIDE_HTML });
        case "GetProtocols":
          return env({ protocols: PRIVACY_HTML });
        case "GetAgreement":
          return env({ agreement: RISK_HTML });
        case "EditNickName": {
          if (!phone) return { code: 4, msg: "token expired", data: null };
          const name = String(body?.nikeName ?? body?.nickName ?? body?.nickname ?? "").trim();
          if (!name || name.length > 12)
            return { code: 1, msg: "Please use 1 to 12 characters", data: null };
          await sb.from("g21_users").update({ nickname: name }).eq("phone", phone);
          return env({});
        }
        case "EditUserPhoto": {
          if (!phone) return { code: 4, msg: "token expired", data: null };
          const photo = String(body?.userPhoto ?? body?.photo ?? "").replace(/[^0-9]/g, "");
          if (!photo) return { code: 1, msg: "Pick an avatar first", data: null };
          await sb.from("g21_users").update({ user_photo: photo }).eq("phone", phone);
          return env({});
        }
        case "GetUserAddress":
        case "Transfer":
        case "SetUserLanguage":
        case "OneKeyMarkAllData":
        case "SetOneMessageState":
        case "SetAllMessageState":
        case "NotifyARGameRecover":
        case "UpdateUserFirebaseToken":
        case "UpdateOnlineStatus":
          return env({});
        default:
          console.log("g21 webapi unhandled:", m);
          return env({});
      }
    }
  }
}

// ---------------- static pages (guide / agreements) ----------------
// The H5 renders these three screens straight from innerHTML, so a missing
// endpoint left them blank with only the page title showing.
const PLAYING_GUIDE_HTML = `
<h3>Create your account</h3>
<p>Register with an e-mail address or a mobile number, then enter the 6-digit code we send you. Every new account starts with a welcome balance so you can try the games before depositing.</p>
<h3>Add funds</h3>
<p>Open <b>Wallet &rarr; Deposit</b>, pick the UPI-QR channel, choose or type an amount and pay the shown QR. On this site the balance is credited instantly, so you can start playing right away. The minimum deposit is &#8377;10.</p>
<h3>Pick a lottery</h3>
<p>WinGo (30 sec, 1 min, 3 min, 5 min, 10 min), K3, 5D and TRX WinGo all work the same way: choose the round, pick a colour, a size (Big/Small), Odd/Even or a number, enter your stake and confirm. Each round draws a number from 0 to 9.</p>
<h3>Follow the draws</h3>
<p>The countdown, the five result balls, the game history list and the Chart/Trend panel refresh by themselves when a round ends, so you always see the latest period without reloading the page.</p>
<h3>Withdraw</h3>
<p>Open <b>Wallet &rarr; Withdraw</b>, add a bank account or UPI id once, enter an amount from &#8377;100 up to &#8377;100,000 and confirm with your login password. The balance is held as soon as the request is placed.</p>
<h3>Invite friends</h3>
<p>Share the referral code from your profile. When a friend deposits at least &#8377;200, both of you receive &#8377;55. Adding the site to your desktop pays &#8377;28 once, after the install is real.</p>
<h3>Play responsibly</h3>
<p>Set your own limits and never bet more than you can afford to lose. This is entertainment, not an income.</p>
`;

const PRIVACY_HTML = `
<h3>Confidentiality agreement</h3>
<p>We collect only what is needed to run your account: the e-mail address or mobile number you register with, your nickname and avatar, your wallet and game records. We do not sell or rent personal data to third parties.</p>
<p>Passwords are stored as one-way hashes. One-time codes are kept only until they are used or expire. Payment references are kept for accounting and dispute handling.</p>
<p>You can ask us to correct or delete your personal data at any time through Customer Service. Records required for financial reconciliation are kept for the period the law requires.</p>
<p>By using this site you agree to this handling of your data.</p>
`;

const RISK_HTML = `
<h3>Risk disclosure</h3>
<p>Lottery games involve chance. Past results do not predict future draws and no strategy can guarantee a win. Only stake money you can afford to lose.</p>
<p>Never borrow money to play. If play stops being fun, take a break and use the limits in your account.</p>
<p>Deposits, withdrawals and results are recorded in your account history. Check them regularly and contact Customer Service about any entry you do not recognise.</p>
<p>This site is for adults only. By playing you confirm that you are of legal age in your jurisdiction and that online lottery games are lawful where you live.</p>
`;

// ---------------- in-house mini games (/play) ----------------
const MINI_GAMES = [
  { key: "dice", name: "Dice", blurb: "Call Big/Small, Odd/Even or the exact number" },
  { key: "mines", name: "Mines", blurb: "Reveal safe cells, cash out before a mine" },
  { key: "crash", name: "Aviator", blurb: "The plane climbs; cash out before it flies away" },
  { key: "chicken", name: "Chicken Road", blurb: "Cross lane by lane, cash out before a car hits" }
];
const MINES_CELLS = 16;
const MINES_COUNT = 3;
const CHICKEN_LANES = 20;
const CHICKEN_HIT = 0.1;
function chickenMultiplier(steps: number) {
  return Math.round(Math.pow(1.105, Math.max(0, steps)) * 100) / 100;
}
function minesMultiplier(picks: number) {
  return Math.round((1 + 0.22 * picks) * 100) / 100;
}
async function miniMethod(act: string, body: any, phone: string | null) {
  const me = phone ? await getUser(phone) : null;
  const balance = Number((me as any)?.amount ?? 0);
  if (act === "info") return { code: 0, data: { games: MINI_GAMES, balance } };
  if (act === "history") {
    if (!phone) return { code: 0, data: { list: [] } };
    const { data } = await sb
      .from("g21_mini_rounds")
      .select("id, game, stake, payout, win, created_at")
      .eq("phone", phone)
      .eq("state", "done")
      .order("id", { ascending: false })
      .limit(20);
    return { code: 0, data: { list: data || [] } };
  }
  if (!phone) return { code: 4, msg: "Please log in first", data: null };
  const amount = Math.max(1, Math.min(50000, Math.floor(Number(body?.amount) || 0)));

  if (act === "dice/bet") {
    const pick = String(body?.pick || "big").toLowerCase();
    const bet: any = await sb.rpc("g21_mini_bet", {
      p_phone: phone,
      p_game: "dice",
      p_stake: amount,
      p_data: { pick }
    });
    if (bet.error) return { code: 1, msg: "Bet failed: " + bet.error.message, data: null };
    if (!bet.data?.ok)
      return { code: 1, msg: bet.data?.reason === "balance" ? "Not enough balance" : "Invalid amount", data: null };
    const roll = 1 + Math.floor(Math.random() * 6);
    let mult = 0;
    if (pick === "big") mult = roll >= 4 ? 2 : 0;
    else if (pick === "small") mult = roll <= 3 ? 2 : 0;
    else if (pick === "odd") mult = roll % 2 === 1 ? 2 : 0;
    else if (pick === "even") mult = roll % 2 === 0 ? 2 : 0;
    else mult = Number(pick) === roll ? 5.6 : 0;
    const payout = Math.round(amount * mult);
    const done: any = await sb.rpc("g21_mini_settle", {
      p_id: bet.data.id,
      p_payout: payout,
      p_win: payout > 0,
      p_data: { roll, pick, mult }
    });
    return {
      code: 0,
      data: { roll, pick, win: payout > 0, payout, multiplier: mult, balance: Number(done.data?.balance ?? 0) }
    };
  }

  if (act === "mines/bet") {
    const cells: number[] = [];
    while (cells.length < MINES_COUNT) {
      const c = Math.floor(Math.random() * MINES_CELLS);
      if (cells.indexOf(c) < 0) cells.push(c);
    }
    const bet: any = await sb.rpc("g21_mini_bet", {
      p_phone: phone,
      p_game: "mines",
      p_stake: amount,
      p_data: { mines: cells, picks: [] }
    });
    if (bet.error) return { code: 1, msg: "Bet failed: " + bet.error.message, data: null };
    if (!bet.data?.ok)
      return { code: 1, msg: bet.data?.reason === "balance" ? "Not enough balance" : "Invalid amount", data: null };
    return {
      code: 0,
      data: { roundId: bet.data.id, cells: MINES_CELLS, mines: MINES_COUNT, balance: Number(bet.data.balance ?? 0), multiplier: 1 }
    };
  }

  if (act === "mines/pick" || act === "mines/cash") {
    const id = Number(body?.roundId || 0);
    const { data: round } = await sb
      .from("g21_mini_rounds")
      .select("id, phone, stake, state, data, created_at")
      .eq("id", id)
      .maybeSingle();
    if (!round || round.phone !== phone || round.state !== "open")
      return { code: 1, msg: "This round is already over", data: null };
    const minesArr: number[] = (round.data?.mines || []) as number[];
    const picks: number[] = (round.data?.picks || []) as number[];
    const stake = Number(round.stake);
    if (act === "mines/cash" || picks.length >= MINES_CELLS - MINES_COUNT) {
      const mult = picks.length ? minesMultiplier(picks.length) : 1;
      const payout = Math.round(stake * mult);
      const done: any = await sb.rpc("g21_mini_settle", {
        p_id: id,
        p_payout: payout,
        p_win: payout > stake,
        p_data: { cashed: true, multiplier: mult }
      });
      return {
        code: 0,
        data: { cashed: true, payout, multiplier: mult, mines: minesArr, balance: Number(done.data?.balance ?? 0) }
      };
    }
    const cell = Math.floor(Number(body?.cell));
    if (cell < 0 || cell >= MINES_CELLS || picks.indexOf(cell) >= 0)
      return { code: 1, msg: "Pick another cell", data: null };
    if (minesArr.indexOf(cell) >= 0) {
      const done: any = await sb.rpc("g21_mini_settle", {
        p_id: id,
        p_payout: 0,
        p_win: false,
        p_data: { hit: cell }
      });
      return { code: 0, data: { hit: true, mines: minesArr, balance: Number(done.data?.balance ?? 0) } };
    }
    const next = picks.concat([cell]);
    await sb
      .from("g21_mini_rounds")
      .update({ data: { ...(round.data || {}), picks: next } })
      .eq("id", id);
    return {
      code: 0,
      data: {
        hit: false,
        cell,
        picks: next,
        multiplier: minesMultiplier(next.length),
        canCash: true
      }
    };
  }

  if (act === "crash/start") {
    const crashAt = Math.round((1.02 + 6.98 * Math.pow(Math.random(), 2)) * 100) / 100;
    const bet: any = await sb.rpc("g21_mini_bet", {
      p_phone: phone,
      p_game: "crash",
      p_stake: amount,
      p_data: { crashAt, started: new Date().toISOString() }
    });
    if (!bet.data?.ok)
      return { code: 1, msg: bet.data?.reason === "balance" ? "Not enough balance" : "Invalid amount", data: null };
    return { code: 0, data: { roundId: bet.data.id, balance: Number(bet.data.balance ?? 0) } };
  }

  if (act === "crash/cash") {
    const id = Number(body?.roundId || 0);
    const { data: round } = await sb
      .from("g21_mini_rounds")
      .select("id, phone, stake, state, data, created_at")
      .eq("id", id)
      .maybeSingle();
    if (!round || round.phone !== phone || round.state !== "open")
      return { code: 1, msg: "This round is already over", data: null };
    const crashAt = Number(round.data?.crashAt || 1.02);
    const elapsed = (Date.now() - new Date(round.created_at).getTime()) / 1000;
    // the plane climbs 0.2x per second, so a cash-out cannot claim more than that
    const maxNow = Math.round((1 + elapsed * 0.2 + 0.3) * 100) / 100;
    const want = Math.max(1, Number(body?.x || 1));
    const x = Math.min(want, maxNow);
    const stake = Number(round.stake);
    if (x >= crashAt) {
      const done: any = await sb.rpc("g21_mini_settle", {
        p_id: id,
        p_payout: 0,
        p_win: false,
        p_data: { crashedAt: crashAt }
      });
      return { code: 0, data: { crashed: true, crashAt, balance: Number(done.data?.balance ?? 0) } };
    }
    const payout = Math.round(stake * x);
    const done: any = await sb.rpc("g21_mini_settle", {
      p_id: id,
      p_payout: payout,
      p_win: true,
      p_data: { cashedAt: x }
    });
    return { code: 0, data: { crashed: false, x, payout, balance: Number(done.data?.balance ?? 0) } };
  }

  if (act === "chicken/start") {
    const bet: any = await sb.rpc("g21_mini_bet", {
      p_phone: phone,
      p_game: "chicken",
      p_stake: amount,
      p_data: { steps: 0 }
    });
    if (bet.error) return { code: 1, msg: "Bet failed: " + bet.error.message, data: null };
    if (!bet.data?.ok)
      return { code: 1, msg: bet.data?.reason === "balance" ? "Not enough balance" : "Invalid amount", data: null };
    return {
      code: 0,
      data: { roundId: bet.data.id, steps: 0, multiplier: 1, balance: Number(bet.data.balance ?? 0) }
    };
  }

  if (act === "chicken/step" || act === "chicken/cash") {
    const id = Number(body?.roundId || 0);
    const { data: round } = await sb
      .from("g21_mini_rounds")
      .select("id, phone, stake, state, data, created_at")
      .eq("id", id)
      .maybeSingle();
    if (!round || round.phone !== phone || round.state !== "open")
      return { code: 1, msg: "This round is already over", data: null };
    const stake = Number(round.stake);
    const steps = Number(round.data?.steps || 0);
    const mult = chickenMultiplier(steps);
    if (act === "chicken/cash" || steps >= CHICKEN_LANES) {
      const payout = Math.round(stake * mult);
      const done: any = await sb.rpc("g21_mini_settle", {
        p_id: id,
        p_payout: payout,
        p_win: payout > stake,
        p_data: { cashed: true, steps, multiplier: mult }
      });
      return {
        code: 0,
        data: {
          cashed: true,
          crossed: steps >= CHICKEN_LANES,
          steps,
          multiplier: mult,
          payout,
          balance: Number(done.data?.balance ?? 0)
        }
      };
    }
    if (Math.random() < CHICKEN_HIT) {
      const done: any = await sb.rpc("g21_mini_settle", {
        p_id: id,
        p_payout: 0,
        p_win: false,
        p_data: { hit: steps + 1 }
      });
      return { code: 0, data: { hit: true, steps: steps + 1, balance: Number(done.data?.balance ?? 0) } };
    }
    const next = steps + 1;
    await sb
      .from("g21_mini_rounds")
      .update({ data: { ...(round.data || {}), steps: next } })
      .eq("id", id);
    return {
      code: 0,
      data: { hit: false, steps: next, multiplier: chickenMultiplier(next), canCash: true }
    };
  }

  return { code: 1, msg: "Unknown game action", data: null };
}

// ---------------- lottery SaaS ----------------
function parseBetContent(content: string): { playType: string; playBet: string } {
  const idx = content.indexOf("_");
  return {
    playType: idx >= 0 ? content.slice(0, idx) : content,
    playBet: idx >= 0 ? content.slice(idx + 1) : ""
  };
}

// round lengths per family, shared by the webapi and the standalone lottery host
function lottoTypeList(fam: "WinGo" | "K3" | "D5" | "TrxWinGo") {
  const rows: Record<string, any[]> = {
    WinGo: [
      { typeID: 30, tabName: "WinGo 30s", intervalM: 0.5, scope: "1|10|100|1000", sort: 5 },
      { typeID: 1, tabName: "WinGo 1Min", intervalM: 1, scope: "1|10|100|1000", sort: 4 },
      { typeID: 2, tabName: "WinGo 3Min", intervalM: 3, scope: "1|10|100|1000", sort: 3 },
      { typeID: 3, tabName: "WinGo 5Min", intervalM: 5, scope: "1|10|100|1000", sort: 2 },
      { typeID: 4, tabName: "WinGo 10Min", intervalM: 10, scope: "1|10|100|1000", sort: 1 }
    ],
    K3: [
      { typeID: 9, tabName: "K3 1Min", intervalM: 1, scope: "1|10|100|1000", sort: 4 },
      { typeID: 10, tabName: "K3 3Min", intervalM: 3, scope: "1|10|100|1000", sort: 3 },
      { typeID: 11, tabName: "K3 5Min", intervalM: 5, scope: "1|10|100|1000", sort: 2 },
      { typeID: 12, tabName: "K3 10Min", intervalM: 10, scope: "1|10|100|1000", sort: 1 }
    ],
    D5: [
      { typeID: 5, tabName: "5D 1Min", intervalM: 1, scope: "1|10|100|1000", sort: 4 },
      { typeID: 6, tabName: "5D 3Min", intervalM: 3, scope: "1|10|100|1000", sort: 3 },
      { typeID: 7, tabName: "5D 5Min", intervalM: 5, scope: "1|10|100|1000", sort: 2 },
      { typeID: 8, tabName: "5D 10Min", intervalM: 10, scope: "1|10|100|1000", sort: 1 }
    ],
    TrxWinGo: [
      { typeID: 13, tabName: "Trx WinGo 1Min", intervalM: 1, scope: "1|10|100|1000", sort: 4 },
      { typeID: 14, tabName: "Trx WinGo 3Min", intervalM: 3, scope: "1|10|100|1000", sort: 3 },
      { typeID: 15, tabName: "Trx WinGo 5Min", intervalM: 5, scope: "1|10|100|1000", sort: 2 },
      { typeID: 16, tabName: "Trx WinGo 10Min", intervalM: 10, scope: "1|10|100|1000", sort: 1 }
    ]
  };
  return rows[fam].map((t) => ({ ...t, gamePresentation: null, betMultiple: "1|5|10|20|50|100" }));
}

async function lotteryMethod(m: string, url: URL, body: any, phone: string | null): Promise<any> {  const gameCode = url.searchParams.get("gameCode") || body?.gameCode;
  switch (m) {
    case "GetGameInfo":
      return gameInfoFor(gameCode || "WinGo_30S");
    case "GetBetLimit":
      return [];
    case "GetGameIntroduce":
      return { html: "<p><b>Rules</b></p><p>Pick a number, colour, Big/Small or Odd/Even before the round closes. Wins pay at the shown rate.</p>" };
    case "GetGameList":
      return gameMenu();
    // the round selector: without it the H5 split into 1/3/5/10 min has no
    // intervalM, the countdown cannot start, and nothing on the page refreshes
    case "GetTypeList":
      return lottoTypeList("WinGo");
    case "GetK3TypeList":
      return lottoTypeList("K3");
    case "Get5DtypeList":
      return lottoTypeList("D5");
    case "GetTRXtypeList":
    case "WinTxrGetTRXtypeList":
      return lottoTypeList("TrxWinGo");
    case "GetHistoryIssuePage":
    case "GetTrendStatistics": {
      const pno = Number(url.searchParams.get("pageNo") || body?.pageNo || 1);
      const psz = Number(url.searchParams.get("pageSize") || body?.pageSize || 10);
      await loadOverrides();
      return await historyPage(gameCode || "WinGo_30S", pno, psz);
    }
    : {
  if (!phone) return case "GetUserInfo"{ code: 4 };
  const u = await getUser(phone);
  return { ...u, totalAmount: u.amount };
}
    case "GetBalance": {
      if (!phone) return { balance: 10 };
      await settlePhone(phone);
      return { balance: (await getUser(phone)).amount };
    }
    case "GetWinLossResult": {
      const issue = url.searchParams.get("issueNumber") || body?.issueNumber;
      if (!issue || !phone) return { status: null, winAmount: 0, issueNumber: issue };
      await settlePhone(phone);
      const { data: rows } = await sb
        .from("g21_orders")
        .select("state, amount, multiple, win_llose")
        .eq("phone", phone)
        .eq("issue_number", issue);
      if (!rows || !rows.length) return { status: null, winAmount: 0, issueNumber: issue };
      const allSettled = rows.every((r: any) => r.state !== 2);
      if (!allSettled) return { status: null, winAmount: 0, issueNumber: issue };
      const wins = rows.filter((r: any) => r.state === 1);
      const winAmount = wins.reduce(
        (s: number, r: any) => s + Number(r.win_llose) + Number(r.amount) * Number(r.multiple),
        0
      );
      return { status: wins.length > 0, winAmount, issueNumber: issue };
    }
    case "GetRecordPage": {
      const pageNo = Number(url.searchParams.get("pageNo") || body?.pageNo || 1);
      const pageSize = Number(url.searchParams.get("pageSize") || body?.pageSize || 10);
      if (!phone) return { list: [], totalPage: 1, totalCount: 0 };
      // the H5 record page sends gameCode as a query param (GET)
      const gc =
        body?.gameCode ||
        url.searchParams.get("gameCode") ||
        (null as string | null);
      const page: any = await orderPage(phone, gc ? String(gc) : null, pageNo, pageSize);
      return page;
    }
    case "WinGoBet":
    case "WinGoBatchBet":
    case "TrxWinGoBet":
    case "K3Bet":
    case "D5Bet":
    case "VideoWinGoBet":
    case "MotoRaceBet": {
      if (!phone) return { code: 4 };
      const code = body.gameCode;
      const issue = String(body.issueNumber);
      if (!familyOf(code) || !issue) return { code: 1, msg: "invalid bet" };
      const contents: string[] = Array.isArray(body.betContent)
        ? body.betContent
        : [body.betContent];
      // the K3 "two same multi" grid sends the pair and the differing digit as
      // two slips ("NumSame2Mult_11" + "NumSame2Mult2_3"); store them as one bet
      const pairSlips = contents.filter((c) => String(c).startsWith("NumSame2Mult_"));
      const thirdSlips = contents
        .filter((c) => String(c).startsWith("NumSame2Mult2_"))
        .map((c) => String(c).split("_")[1]);
      const slips = contents.filter((c) => !/^NumSame2Mult2?_/.test(String(c)));
      if (pairSlips.length && thirdSlips.length) {
        for (const p of pairSlips)
          slips.push(String(p) + "_" + thirdSlips.join("_"));
      } else slips.push(...pairSlips);
      const amount = Math.max(1, Number(body.amount) || 1);
      const multiple = Math.max(1, Number(body.betMultiple) || 1);
      const allRates = gameInfoFor(code).rates || [];
      for (const c of slips) {
        if (c === undefined || c === null) continue;
        const q = parseBetContent(String(c));
        const rate =
          allRates.find(
            (r) => r.playType === q.playType && String(r.playBet ?? "") === q.playBet
          ) ||
          allRates.find((r) => r.playType === q.playType) ||
          { playRate: 2 };
        const res: any = await sb.rpc("g21_place_bet", {
          p_phone: phone,
          p_game_code: code,
          p_issue: issue,
          p_play_type: q.playType,
          p_play_bet: q.playBet,
          p_rate: rate.playRate,
          p_amount: amount,
          p_multiple: multiple
        });
        if (res.error) {
          console.error("g21_place_bet failed", c, res.error);
          return { code: 1, msg: "bet failed: " + res.error.message };
        }
        if (res.data === "insufficient")
          return { code: 1, msg: "Insufficient balance" };
      }
      return {};
    }
    case "GetFollowPlanList":
      return { list: [], totalPage: 0, totalCount: 0 };
    case "GetFollowRule":
      return { rules: [] };
    case "GetFollowRecord":
      return { list: [], totalPage: 0 };
    case "AddFollowRecord":
      return { id: Date.now() };
    case "StopFollowRecord":
      return {};
    case "GetHistoryFollowRecordPageList":
      return { list: [], totalPage: 0, totalCount: 0 };
    case "GetDragonList":
      return [];
    default: {
      // the standalone H5 lottery pages call /api/Lottery/<name> for the same
      // actions the app calls on /api/webapi; unwrap the shared implementation
      // instead of answering with an empty body (which blanked those pages)
      const alt: any = await inAppLottery(m, body, phone);
      if (alt && typeof alt === "object" && "data" in alt) return alt.data;
      console.log("g21 lottery unhandled:", m);
      return null;
    }
  }
}

// ---------------- in-app lottery API (/api/webapi/*) ----------------
// The H5 pages talk to the same webapi host as the rest of the app, so every
// lottery endpoint the bundle knows about must answer here. Reads are served
// from the deterministic engine; bets go through g21_place_bet so the wallet
// and the win/loss settlement stay in one place.
const LOTTERY_TYPE_CODES: Record<number, string> = {
  1: "WinGo_1M",
  2: "WinGo_3M",
  3: "WinGo_5M",
  4: "WinGo_10M",
  30: "WinGo_30S",
  13: "TrxWinGo_1M",
  14: "TrxWinGo_3M",
  15: "TrxWinGo_5M",
  16: "TrxWinGo_10M",
  9: "K3_1M",
  10: "K3_3M",
  11: "K3_5M",
  12: "K3_10M",
  5: "D5_1M",
  6: "D5_3M",
  7: "D5_5M",
  8: "D5_10M"
};
function codeForType(t: any, fallback = "WinGo_1M"): string {
  return LOTTERY_TYPE_CODES[Number(t)] || fallback;
}
function lotteryIssue(code: string) {
  const iv = Math.max(30000, intervalMin(code) * 60000);
  const now = Date.now();
  const seq = Math.floor(now / iv);
  const start = seq * iv;
  return {
    issueNumber: issueNo(code, seq),
    startTime: fmtTime(new Date(start)),
    endTime: fmtTime(new Date(start + iv)),
    // Reported 3 s in the past on purpose. The H5 turns this pair into its own
    // countdown and re-fetches the round (and the history) when it hits zero; a
    // second-level truncation made it fire just before the boundary, so the list
    // came back with the round that had already finished missing - the page then
    // looked a whole round behind until the next draw.
    serviceTime: fmtTime(new Date(now - 3000)),
    intervalM: intervalMin(code),
    state: 1,
    premium: "",
    // the H5 countdown reads these four names directly on some screens
    gameNo: issueNo(code, seq),
    beginTime: fmtTime(new Date(start)),
    currentTime: fmtTime(new Date(now - 3000)),
    passTime: Math.max(0, Math.floor((start + iv - now + 3000) / 1000))
  };
}
function resultItem(code: string, item: any) {
  const sum = Number(item?.sum ?? 0);
  return {
    ...item,
    colour: item?.color ?? "",
    sumCount: sum,
    numberSum: sum,
    addTime: item?.createTime || fmtTime(new Date()),
    isWin: 0
  };
}
async function lotteryResults(code: string, pn = 1, ps = 10) {
  const page = await historyPage(code, pn, ps);
  return { ...page, list: page.list.map((i: any) => resultItem(code, i)) };
}

// The "Statistic (last 100 Periods)" panel of the chart tab. The H5 reads a bare
// array whose rows are tagged type 1..4 and carry number_0 .. number_9; without
// it the chart renders empty no matter how often the list refreshes.
async function lotteryStats(code: string) {
  const cur = seqAt(code, Date.now());
  await lockAutoRounds(code);
  await loadAutoResults(code, 105);
  const nums: number[] = [];
  for (let i = 1; i <= 100; i++) {
    const d = Number(pickDraw(code, cur - i).digits[0] ?? 0);
    nums.push(Number.isFinite(d) ? d : 0);
  }
  const freq = new Array(10).fill(0);
  const lastSeen = new Array(10).fill(-1);
  const gaps: number[][] = Array.from({ length: 10 }, () => []);
  const run = new Array(10).fill(0);
  const best = new Array(10).fill(0);
  // nums[0] is the newest draw; walk oldest -> newest so streaks grow forward
  for (let idx = nums.length - 1; idx >= 0; idx--) {
    const d = nums[idx];
    freq[d]++;
    if (lastSeen[d] >= 0) gaps[d].push(lastSeen[d] - idx - 1);
    lastSeen[d] = idx;
    for (let x = 0; x < 10; x++) {
      run[x] = x === d ? run[x] + 1 : 0;
      if (run[x] > best[x]) best[x] = run[x];
    }
  }
  const missing = lastSeen.map((pos) => (pos < 0 ? nums.length : pos));
  const avg = gaps.map((g) => (g.length ? Math.round(g.reduce((a, b) => a + b, 0) / g.length) : 0));
  const row = (type: number, vals: number[]) => {
    const o: any = { type };
    vals.forEach((v, i) => (o["number_" + i] = v));
    return o;
  };
  return [
    row(0, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]), // header: the ten numbers
    row(4, avg), // Avg missing
    row(3, best), // Max consecutive
    row(2, missing), // Missing
    row(1, freq) // Frequency
  ];
}

// The win/lose banner. After a bet the H5 asks for the result of that period and
// shows a tip for every entry whose state is no longer 2 (2 = still running).
// One banner per round, not one per bet: when any bet of the round won, the
// single win tip shows the total payout of the winning bets (stake back +
// after-tax win — exactly what the history rows credit). Only when the whole
// round lost does it fall back to one lose tip with the total loss. The WinGo
// page expects an array here; K3/5D (single=true) get the same one tip as an
// object.
async function winTheLottery(phone: string | null, code: string, body: any, single = false) {
  const empty = single ? { state: 2 } : [];
  if (!phone) return empty;
  await settlePhone(phone);
  const raw =
    body?.issueNumber ?? body?.issueNumbers ?? body?.issueNumberList ?? body?.gameNo ?? body?.issue ?? null;
  const wants: string[] = Array.isArray(raw)
    ? raw.map((x: any) => String(x))
    : raw
      ? [String(raw)]
      : [];
  let q: any = sb
    .from("g21_orders")
    .select("id, game_code, issue_number, state, amount, multiple, win_llose, result_number")
    .eq("phone", phone)
    .order("id", { ascending: false });
  q = wants.length ? q.in("issue_number", wants) : q.limit(3);
  const { data } = await q;
  const settled = ((data || []) as any[]).filter((o) => Number(o.state) !== 2);
  if (!settled.length) return empty;
  const wins = settled.filter((o) => Number(o.state) === 1);
  let gc = String(code);
  let seq = NaN;
  for (const o of settled) {
    gc = String(o.game_code || code);
    seq = Number(String(o.issue_number).slice(-8));
  }
  // one tip's amount: the total payout of the winning bets (stake back +
  // after-tax win — what the history rows credit), or the total loss when the
  // whole round lost
  let winAmount = 0;
  if (wins.length) {
    for (const o of wins) winAmount += Number(o.amount) * Number(o.multiple) + Number(o.win_llose ?? 0);
  } else {
    for (const o of settled) winAmount += Number(o.win_llose ?? 0);
  }
  winAmount = Math.round(winAmount * 100) / 100;
  const o = settled[0];
  const r = pickDraw(gc, seq);
  const fam = familyOf(gc) || "WinGo";
  const colour =
    fam === "WinGo" || fam === "TrxWinGo" || fam === "VideoWinGo" ? r.color : "";
  const tip = {
    id: o.id,
    orderId: o.id,
    state: wins.length ? 1 : 0,
    number: String(o.result_number ?? r.number ?? r.digits[0] ?? 0),
    premium: String(r.premium ?? ""),
    sum: Number(r.sum ?? 0),
    sumCount: Number(r.sum ?? 0),
    colour,
    color: colour,
    winAmount,
    amount: 0,
    typeName: gameDisplayName(gc),
    issueNumber: String(o.issue_number),
    gameCode: gc,
    createTime: fmtTime(new Date())
  };
  return single ? tip : [tip];
}
async function lotteryOne(code: string) {
  return resultItem(code, (await historyList(code, 1))[0] || {});
}
async function lotteryLastFive(code: string) {
  const seq = seqAt(code, Date.now()) - 1;
  await lockAutoRounds(code);
  await loadAutoResults(code, 10);
  const nums: string[] = [];
  for (let i = 0; i < 5; i++) nums.push(String(pickDraw(code, seq - i).digits[0] ?? 0));
  return { number: nums.join(","), list: nums };
}
// recent winners strip ("Winning information")
async function lotteryWinners(code: string) {
  const { data } = await sb
    .from("g21_orders")
    .select("phone, win_llose, issue_number, created_at, game_code")
    .gt("win_llose", 0)
    .order("id", { ascending: false })
    .limit(12);
  const list = ((data || []) as any[]).map((o) => ({
    userName: "Mem***" + String(o.phone || "").slice(-3),
    nickName: "Mem***" + String(o.phone || "").slice(-3),
    phone: String(o.phone || "").slice(0, 3) + "****" + String(o.phone || "").slice(-2),
    amount: Number(o.win_llose),
    winAmount: Number(o.win_llose),
    reward: Number(o.win_llose),
    issueNumber: String(o.issue_number || ""),
    createTime: fmtTime(new Date(o.created_at)),
    gameName: String(o.game_code || code).replace(/_/g, " ")
  }));
  return { list, totalCount: list.length };
}
const RULE_HTML =
  "<p><b>How to play</b></p><p>Pick a number, colour, Big/Small or Odd/Even. When the countdown ends the draw is published and winning bets are paid to your wallet automatically.</p><p>Winning amounts are stake x rate. The rate for each selection is shown on the bet screen.</p>";
function lotteryRule() {
  return { gamePresentation: RULE_HTML, rule: RULE_HTML, content: RULE_HTML, html: RULE_HTML };
}

// WinGo / TrxWinGo selection: gameType 0 = colour, 1 = number, 2 = big/small
function winGoSelections(body: any): Bet[] {
  const gt = Number(body?.gameType ?? 0);
  const st = body?.selectType;
  const out: Bet[] = [];
  if (gt === 2) {
    out.push({ playType: "BigSmall", playBet: Number(st) === 13 || String(st).toUpperCase() === "H" ? "big" : "small" });
    return out;
  }
  if (gt === 0) {
    const c = Number(st);
    const name = c === 10 ? "red" : c === 11 ? "green" : c === 12 ? "violet" : String(st).toLowerCase();
    out.push({ playType: "Color", playBet: name });
    return out;
  }
  for (const d of String(st ?? "").split(/[|,]/).filter((s) => s !== ""))
    if (/^\d+$/.test(d)) out.push({ playType: "Num", playBet: d });
  return out;
}
// K3 selection strings: "5,7,H" (sum), "|5|" (same number), "|AAA|" etc.
function k3Selections(body: any): Bet[] {
  const gt = String(body?.gameType ?? "");
  const st = String(body?.selectType ?? "");
  const out: Bet[] = [];
  const groups = gt.split(",").filter(Boolean).map(Number);
  if (groups.indexOf(1) >= 0) {
    for (const d of st.split(",").map((s) => s.trim()).filter(Boolean))
      if (/^(3|4|5|6|7|8|9|10|11|12|13|14|15|16|17|18)$/.test(d))
        out.push({ playType: "SumNum", playBet: d });
  }
  if (groups.indexOf(2) >= 0) {
    for (const d of st.split(",").map((s) => s.trim()).filter(Boolean)) {
      const v = d.toUpperCase();
      if (["H", "L", "A", "B"].includes(v))
        out.push({ playType: "SumBigSmall", playBet: v === "H" || v === "A" ? "H" : "L" });
    }
  }
  if (groups.indexOf(3) >= 0) {
    for (const d of st.split(",").map((s) => s.trim()).filter(Boolean)) {
      const v = d.toUpperCase();
      if (["O", "E", "C", "D"].includes(v))
        out.push({ playType: "SumOddEven", playBet: v === "O" || v === "C" ? "O" : "E" });
    }
  }
  if (/\|AAA\|/.test(st)) out.push({ playType: "NumSame3All", playBet: "3TT" });
  if (/\|ABC\|/.test(st)) out.push({ playType: "NumDiff3", playBet: "1_2_3_4_5_6" });
  const singles = [...st.matchAll(/\|([1-6])\|/g)].map((x) => x[1]);
  if (singles.length) {
    if (groups.indexOf(9) >= 0) {
      out.push({ playType: "NumDiff3", playBet: singles.join("_") });
    } else if (groups.indexOf(7) >= 0) {
      for (const d of singles) out.push({ playType: "NumSame3", playBet: d });
    } else {
      for (const d of singles) out.push({ playType: "NumSame2", playBet: d });
    }
  }
  const pairs = [...st.matchAll(/:([1-6]):/g)].map((x) => x[1]);
  if (pairs.length && groups.indexOf(5) >= 0) out.push({ playType: "NumDiff2", playBet: pairs.join("_") });
  const dots = [...st.matchAll(/\.([1-6])\./g)].map((x) => x[1]);
  if (dots.length && groups.indexOf(4) >= 0) out.push({ playType: "NumDiff2", playBet: dots.join("_") });
  return out;
}
// 5D: gameType 1..5 = position, 6 = sum; selectType "1|2" or "H"/"L"/"O"/"E"
function d5Selections(body: any): Bet[] {
  const gt = Number(body?.gameType ?? 0);
  const st = String(body?.selectType ?? "");
  const positions = ["First", "Second", "Third", "Fourth", "Fifth"];
  const out: Bet[] = [];
  if (gt >= 1 && gt <= 5) {
    const pos = positions[gt - 1];
    for (const d of st.split(/[|,]/).map((s) => s.trim()).filter(Boolean)) {
      if (/^\d$/.test(d)) out.push({ playType: pos + "Num", playBet: d });
      else if (/^[HL]$/i.test(d)) out.push({ playType: pos + "BigSmall", playBet: d.toUpperCase() });
      else if (/^[OE]$/i.test(d)) out.push({ playType: pos + "OddEven", playBet: d.toUpperCase() });
    }
    return out;
  }
  for (const d of st.split(/[|,]/).map((s) => s.trim()).filter(Boolean)) {
    if (/^[HL]$/i.test(d)) out.push({ playType: "SumBigSmall", playBet: d.toUpperCase() });
    else if (/^[OE]$/i.test(d)) out.push({ playType: "SumOddEven", playBet: d.toUpperCase() });
  }
  return out;
}
// place every selection of a multi-pick slip as its own order
async function placeSlip(
  phone: string,
  code: string,
  issue: string,
  sels: Bet[],
  stake: number,
  multiple: number
) {
  if (!sels.length) return { code: 1, msg: "Choose at least one number", data: null };
  const rates = gameInfoFor(code).rates || [];
  for (const b of sels) {
    const rate =
      rates.find((r) => r.playType === b.playType && String(r.playBet ?? "") === b.playBet) ||
      rates.find((r) => r.playType === b.playType) ||
      { playRate: 2 };
    const res: any = await sb.rpc("g21_place_bet", {
      p_phone: phone,
      p_game_code: code,
      p_issue: issue,
      p_play_type: b.playType,
      p_play_bet: b.playBet,
      p_rate: rate.playRate,
      p_amount: stake,
      p_multiple: multiple
    });
    if (res.error) return { code: 1, msg: res.error.message, data: null };
    if (res.data === "insufficient") return { code: 1, msg: "Insufficient balance", data: null };
  }
  return env({ issueNumber: issue, balance: (await getUser(phone)).amount });
}
// ---- Bingo18 (three dice, 1 minute) ----
const BINGO_CODE = "Bingo18_1M";
const BINGO_ROWS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
function bingoOdds() {
  const list: any[] = [
    { playId: 1, groupId: 1, betType: "Small", odds: "2.0" },
    { playId: 2, groupId: 1, betType: "Drawn", odds: "3.0" },
    { playId: 3, groupId: 1, betType: "Big", odds: "5.0" }
  ];
  let id = 4;
  for (const n of BINGO_ROWS) list.push({ playId: id++, groupId: 1, betType: String(n), odds: String(K3_SUM_RATE[n] ?? 2) });
  for (const a of ["1", "2", "3"]) list.push({ playId: id++, groupId: 2, betType: a, odds: a === "1" ? "2.0" : a === "2" ? "5.0" : "34.56" });
  list.push({ playId: id++, groupId: 3, betType: "1", odds: "5.0" });
  list.push({ playId: id++, groupId: 4, betType: "1", odds: "34.56" });
  list.push({ playId: id++, groupId: 4, betType: "2", odds: "207.36" });
  return list;
}
function bingoRate(groupId: number, selectType: string, digits: number[]): number {
  const sum = digits.reduce((a, b) => a + b, 0);
  if (groupId === 1) {
    const st = String(selectType);
    if (/^small$/i.test(st)) return sum <= 9 ? 2 : 0;
    if (/^drawn$|^and$/i.test(st)) return sum === 10 || sum === 11 ? 3 : 0;
    if (/^big$/i.test(st)) return sum >= 12 ? 5 : 0;
    if (/^\d+$/.test(st)) return Number(st) === sum ? K3_SUM_RATE[sum] ?? 2 : 0;
    return 0;
  }
  const st = String(selectType);
  const picks = st.split(/[,\s|]+/).filter(Boolean);
  if (groupId === 2) {
    if (picks.length === 1) return digits.includes(Number(picks[0])) ? 2 : 0;
    if (picks.length === 2) {
      const need = picks.map(Number);
      const have = [...digits];
      for (const n of need) {
        const i = have.indexOf(n);
        if (i < 0) return 0;
        have.splice(i, 1);
      }
      return 5;
    }
    if (picks.length >= 3) {
      const sorted = [...digits].sort().join("");
      return sorted === [...picks.map(Number)].sort().join("") ? 34.56 : 0;
    }
    return 0;
  }
  if (groupId === 3) {
    const d = Number(picks[0]);
    return digits.filter((x) => x === d).length >= 2 ? 5 : 0;
  }
  if (groupId === 4) {
    if (/\*\*\*/.test(st)) return digits[0] === digits[1] && digits[1] === digits[2] ? 34.56 : 0;
    if (picks.length >= 3) {
      const sorted = [...digits].sort().join("");
      return sorted === [...picks.map(Number)].sort().join("") ? 207.36 : 0;
    }
    return 0;
  }
  return 0;
}
// ---- 4D (four digits, three draws a day) ----
const FOURD_TIMES = ["13:00:00", "17:00:00", "21:00:00"];
function fourDDigits(date: string, type: number): number[] {
  // same rule as the WinGo draws: past dates keep the published seed, later
  // ones are keyed with the server salt so the 4D result is not derivable
  const base = "4D#" + date + "#" + type;
  const seed =
    !DRAW_SALT || date < DRAW_SALT_FROM_DAY
      ? hashStr(base)
      : hashStr(DRAW_SALT + "|" + base) ^ hashStr(base + "|" + DRAW_SALT);
  const rnd = rand(seed);
  return Array.from({ length: 4 }, () => Math.floor(rnd() * 10));
}
function fourDIssues() {
  const out: any[] = [];
  // 4D runs on the IST calendar: each day is labelled by its IST date and the
  // three draws fire at the displayed IST times (see settle4d's drawAt)
  const now = new Date();
  const ist = new Date(now.getTime() + 19800000);
  const base = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
  for (let d = 0; d < 7; d++) {
    const day = new Date(base + d * 86400000);
    const date = fmtTime(day).slice(0, 10);
    const games = FOURD_TIMES.map((t, i) => ({
      type: i + 1,
      typeId: i + 1,
      typeName: "4D " + t.slice(0, 5),
      issueNumber: date.replace(/-/g, "") + "-" + (i + 1),
      date,
      drawTime: date + " " + t,
      startTime: fmtTime(day).slice(0, 10) + " " + t,
      endTime: fmtTime(new Date(day.getTime() + 86400000)).slice(0, 10) + " " + FOURD_TIMES[Math.min(i + 1, 2)]
    }));
    out.push({ date, games });
  }
  return out;
}
async function fourDResults() {
  // freeze a draw that has come due before the page renders it, so the digits
  // on screen are the digits settlement pays on
  await lockAuto4D();
  await loadAutoResults("4D", 40);
  const out: any[] = [];
  // same IST calendar as fourDIssues, so the digits shown match the digits
  // a settled bet was drawn against
  const now = new Date();
  const ist = new Date(now.getTime() + 19800000);
  const base = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
  for (let d = 0; d < 7; d++) {
    const day = new Date(base - d * 86400000);
    const date = fmtTime(day).slice(0, 10);
    for (let i = 0; i < FOURD_TIMES.length; i++) {
      const issue4 = date.replace(/-/g, "") + "-" + (i + 1);
      const ov4 = OVERRIDES.get("4D|" + issue4);
      const od4 = ov4 ? customDraw("4D", ov4) : null;
      const au4 = od4 ? "" : AUTO_CACHE.get("4D|" + issue4) || "";
      const ad4 = au4 ? customDraw("4D", au4) : null;
      const digits = od4 ? od4.digits : ad4 ? ad4.digits : fourDDigits(date, i + 1);
      const rnd = rand(hashStr("4D#special#" + date + "#" + (i + 1)));
      const special = [0, 1, 2].map(() => (Math.floor(rnd() * 9000) + 1000).toString());
      out.push({
        date,
        type: i + 1,
        typeId: i + 1,
        issueNumber: date.replace(/-/g, "") + "-" + (i + 1),
        drawTime: date + " " + FOURD_TIMES[i],
        result: digits.join(""),
        number: digits.join(""),
        firstPrize: digits.join(""),
        secondPrize: fourDDigits(date + "b", i + 1).join(""),
        thirdPrize: fourDDigits(date + "c", i + 1).join(""),
        specialPrize: special.join(","),
        consolationPrize: special.slice(0, 2).join(","),
        openCode: digits.slice(0, 2).join(""),
        sum: digits.reduce((a, b) => a + b, 0)
      });
    }
  }
  return out;
}
function fourDRate(betPay: number, betContent: string, digits: number[]): number {
  const want = String(betContent || "").replace(/R/g, "");
  const drawn = digits.join("");
  const base = 7000;
  if (betPay === 1) return want === drawn ? base : 0;
  // permutation style picks: same digits in any order, priced by arrangements
  const a = [...want].sort().join("");
  const b = [...drawn].sort().join("");
  if (a === b) {
    const unique = new Set(want.split("")).size;
    const div = unique === 4 ? 24 : unique === 3 ? 12 : unique === 2 ? 6 : 1;
    return base / div;
  }
  return 0;
}

// ---------------- in-app lottery dispatch ----------------
const LOTTERY_EPS = new Set([
  "GetGameIssue",
  "GetNoaverageEmerdList",
  "GetEmerdList",
  "GetMyEmerdList",
  "GetWinTheLotteryResult",
  "GetLastFiveIssueNumberResult",
  "GetRuleByTypeId",
  "GetLongDragon",
  "GameBetting",
  "WinGoGameBetting",
  "WinGoGetWinTheLotteryResult",
  "GetTRXtypeList",
  "GetTRXGameIssue",
  "GetTRXNoaverageEmerdList",
  "GetTRXEmerdList",
  "GetTRXMyEmerdList",
  "GetTrxWinTheLotteryResult",
  "GetTRXRuleByTypeId",
  "GameTRXBetting",
  "GetGameK3Issue",
  "GetK3NoaverageEmerdList",
  "GetK3OneEmerd",
  "GetK3OddsList",
  "GetMyK3EmerdList",
  "GetK3TheLotteryResult",
  "GetK3RuleByTypeId",
  "K3GameBetting",
  "GetGame5DIssue",
  "GetNoaverage5DEmerdList",
  "Get5DEmerdList",
  "GetMy5DEmerdList",
  "Get5DOneEmerd",
  "Get5DOddsList",
  "GetD5TheLotteryResult",
  "Get5DRuleByTypeId",
  "Game5DBetting",
  "GetBinguoGameConfig",
  "GetBingo18GameConfig",
  "GetTrendstatistics",
  "GetGameBingo18Issue",
  "GetBingo18OddsList",
  "GetBingo18LastGameResult",
  "GetBingo18BetAmount",
  "GetBingo18Last50Result",
  "GetMyBingo18HistoryBetting",
  "Bingo18Betting",
  "Get4DGameConfig",
  "GetGame4DIssue",
  "GetGameTypeList",
  "Get4DOddsList",
  "Get4DGameResult",
  "Get4DGameResultByType",
  "GetMy4DHistoryBetting",
  "D4GameBetting",
  "D4GameCancelOrder",
  "GetLotteryRankList",
  "GetLotteryResult7Day",
  "GetUserRankList"
]);
// the H5 uses the same 5-entry odds table for number + big/small + odd/even
function numberOdds(numberRate: number) {
  return [
    { playID: 1, playType: 1, playBet: "0-9", playResult: "0-9", playRate: numberRate, playRate_Original: numberRate },
    { playID: 2, playType: 2, playBet: "H", playResult: "H", playRate: 2, playRate_Original: 2 },
    { playID: 3, playType: 2, playBet: "L", playResult: "L", playRate: 2, playRate_Original: 2 },
    { playID: 4, playType: 3, playBet: "O", playResult: "O", playRate: 2, playRate_Original: 2 },
    { playID: 5, playType: 3, playBet: "E", playResult: "E", playRate: 2, playRate_Original: 2 }
  ];
}
function emptyPage() {
  return { list: [], pageNo: 1, totalPage: 1, totalCount: 0 };
}
// a stored order is shown again as the raw slip the page sent (gameType/selectType)
function playToSelect(playType: string, playBet: string): { gameType: string; selectType: string } {
  const pt = String(playType || "");
  const pb = String(playBet || "");
  if (pt === "Num") return { gameType: "1", selectType: pb };
  // the record list renders colours as a dot (item-l-red/green/violet) and
  // big/small as text (item-l-big/small), so these stay words, not codes
  if (pt === "Color")
    return {
      gameType: "0",
      selectType: pb.toLowerCase() === "green" ? "green" : pb.toLowerCase() === "violet" ? "violet" : "red"
    };
  if (pt === "BigSmall") return { gameType: "2", selectType: /big|^h$/i.test(pb) ? "big" : "small" };
  if (pt === "SumNum") return { gameType: "1", selectType: pb };
  if (pt === "SumBigSmall") return { gameType: "2", selectType: /big|^h$/i.test(pb) ? "H" : "L" };
  if (pt === "SumOddEven") return { gameType: "3", selectType: /odd|^o$/i.test(pb) ? "O" : "E" };
  if (pt.startsWith("NumSame2")) return { gameType: "6", selectType: "|" + pb + "|" };
  if (pt === "NumSame3") return { gameType: "7", selectType: "|" + pb + "|" };
  if (pt === "NumSame3All") return { gameType: "8", selectType: "|AAA|" };
  if (pt === "NumDiff3") return { gameType: "9", selectType: "|ABC|" };
  if (pt === "NumDiff2") return { gameType: "5", selectType: pb };
  const positions = ["First", "Second", "Third", "Fourth", "Fifth"];
  const posIdx = positions.findIndex((p) => pt.startsWith(p));
  if (posIdx >= 0) {
    const kind = pt.slice(positions[posIdx].length);
    const gt = String(posIdx + 1);
    if (kind === "Num") return { gameType: gt, selectType: pb };
    if (kind === "BigSmall") return { gameType: gt, selectType: /big|^h$/i.test(pb) ? "H" : "L" };
    return { gameType: gt, selectType: /odd|^o$/i.test(pb) ? "O" : "E" };
  }
  if (pt.startsWith("Bingo")) return { gameType: pt.replace("Bingo", ""), selectType: pb };
  if (pt.startsWith("4DPay")) return { gameType: pt.replace("4DPay", ""), selectType: pb };
  return { gameType: "1", selectType: pb };
}
function lotteryRow(o: any) {
  const base = betRecordRow(o);
  const sel = playToSelect(o.play_type, o.play_bet);
  const stake = Number(o.amount) * Number(o.multiple);
  const won = Number(o.win_llose);
  return {
    ...base,
    gameType: sel.gameType,
    selectType: sel.selectType,
    betCount: Number(o.multiple),
    amountSum: stake,
    betAmount: stake,
    status: Number(o.state),
    state: Number(o.state),
    createTime: fmtTime(new Date(o.created_at)),
    betTime: fmtTime(new Date(o.created_at)),
    issueEndTime: fmtTime(new Date(o.created_at)),
    resultSum: base.sum,
    winLose: won,
    winLoseAmount: won,
    winAmount: won > 0 ? stake + won : 0
  };
}
async function lotteryBets(phone: string, code: string, pn: number, ps: number) {
  await settlePhone(phone);
  const { data, count } = await sb
    .from("g21_orders")
    .select("*", { count: "exact" })
    .eq("phone", phone)
    .eq("game_code", code)
    .order("id", { ascending: false })
    .range((pn - 1) * ps, pn * ps - 1);
  return {
    list: ((data || []) as any[]).map(lotteryRow),
    pageNo: pn,
    totalPage: Math.max(1, Math.ceil((count || 0) / ps)),
    totalCount: count || 0
  };
}
async function slipBet(
  body: any,
  phone: string | null,
  code: string,
  sels: Bet[]
) {
  if (!phone) return { code: 4, msg: "token expired", data: null };
  const issue = String(body?.issuenumber ?? body?.issueNumber ?? "");
  if (!issue) return { code: 1, msg: "The round is closed, please refresh", data: null };
  const stake = Math.max(1, Math.floor(Number(body?.amount ?? body?.betAmount ?? 1)));
  const multiple = Math.max(1, Math.floor(Number(body?.betCount ?? body?.multiple ?? 1)));
  return placeSlip(phone, code, issue, sels, stake, multiple);
}
async function inAppLottery(m: string, body: any, phone: string | null): Promise<any | null> {
  if (!LOTTERY_EPS.has(m)) return null;
  // results the player reads must be the draws that paid them, operator
  // overrides included (cached for a few seconds, so this is cheap)
  await loadOverrides();
  const pn = Number(body?.pageNo || 1);
  const ps = Number(body?.pageSize || 10);
  const typeId = body?.typeId ?? body?.typeid;
  switch (m) {
    // ---------- WinGo ----------
    case "GetGameIssue":
      return env(lotteryIssue(codeForType(typeId, "WinGo_1M")));
    case "GetNoaverageEmerdList":
      return env(await lotteryResults(codeForType(typeId, "WinGo_1M"), pn, ps));
    case "GetEmerdList":
      return env(await lotteryStats(codeForType(typeId, "WinGo_1M")));
    case "GetMyEmerdList": {
      if (!phone) return env(emptyPage());
      return env(await lotteryBets(phone, codeForType(typeId, "WinGo_1M"), pn, ps));
    }
    case "GetWinTheLotteryResult":
      return env(await winTheLottery(phone, codeForType(typeId, "WinGo_1M"), body, false));
    case "GetLastFiveIssueNumberResult":
      return env(await lotteryLastFive(codeForType(typeId, "WinGo_1M")));
    case "GetRuleByTypeId":
      return env(lotteryRule());
    case "GetLongDragon": {
      // Dragon assistant (ChangLong) "Latest pedestal": six variant rows the
      // page turns into live countdowns. issueNumber/startTime come from the
      // deterministic engine, so the page's own timer stays in sync with the
      // draw that settles the bet; gameResult is the last settled draw under
      // the same rules settlement uses.
      const nowMs = Date.now();
      const base = (code: string, extra: Record<string, unknown>) => {
        const iv = Math.max(30000, intervalMin(code) * 60000);
        const start = Math.floor(nowMs / iv) * iv;
        return {
          lotteryGameType: 0,
          issueNumber: issueNo(code, Math.floor(start / iv)),
          startTime: start,
          endTime: fmtTime(new Date(start + iv)),
          intervalM: intervalMin(code),
          scope: "1|10|100|1000",
          betMultiple: "1|5|10|20|50|100",
          playRate: null,
          ...extra
        };
      };
      const last = (code: string) => pickDraw(code, seqAt(code, nowMs) - 1);
      await lockAutoRounds("WinGo_1M");
      await lockAutoRounds("K3_3M");
      await lockAutoRounds("D5_1M");
      await lockAutoRounds("D5_3M");
      await loadAutoResults("WinGo_1M", 2);
      await loadAutoResults("K3_3M", 2);
      await loadAutoResults("D5_1M", 2);
      await loadAutoResults("D5_3M", 2);
      const wg = last("WinGo_1M");
      const k3 = last("K3_3M");
      const d5a = last("D5_1M");
      const d5b = last("D5_3M");
      return env({
        list: [
          base("WinGo_1M", {
            type: 1,
            lotteryName: "Win 1 minute",
            issue: 5,
            gameType: 0,
            remark: "BIG,SMALL",
            gameResult: Number(wg.digits[0] ?? 0) >= 5 ? "H" : "L",
            bettingGameType: 2
          }),
          base("K3_3M", {
            type: 10,
            lotteryName: "K3 3 Minute",
            issue: 12,
            gameType: 4,
            remark: "TIE,BIG,SMALL",
            gameResult: Number(k3.sum ?? 0) >= 11 ? "H" : "L",
            bettingGameType: 2,
            scope: "5|10|100|1000"
          }),
          base("D5_3M", {
            type: 6,
            lotteryName: "5D 3 Minute",
            issue: 5,
            gameType: 0,
            remark: "BIG,SMALL",
            gameResult: Number(d5b.sum ?? 0) >= 23 ? "H" : "L",
            bettingGameType: 3
          }),
          base("D5_3M", {
            type: 6,
            lotteryName: "5D 3 Minute",
            issue: 5,
            gameType: 4,
            remark: "BIG,SMALL",
            gameResult: Number(d5b.sum ?? 0) >= 23 ? "H" : "L",
            bettingGameType: 4
          }),
          base("D5_1M", {
            type: 5,
            lotteryName: "5D 1 Minute",
            issue: 8,
            gameType: 2,
            remark: "E_SINGLE,DOUBLE",
            gameResult: Number(d5a.sum ?? 0) % 2 === 1 ? "O" : "E",
            bettingGameType: 4
          }),
          base("D5_1M", {
            type: 5,
            lotteryName: "5D 1 Minute",
            issue: 7,
            gameType: 3,
            remark: "TIE,SINGLE,DOUBLE",
            gameResult: Number(d5a.sum ?? 0) % 2 === 1 ? "O" : "E",
            bettingGameType: 6
          })
        ],
        lotteryGameType: [],
        serviceTime: nowMs,
        amount: null,
        isLogin: phone ? 1 : 0,
        isDaman: 0
      });
    }
    case "GameBetting":
    case "WinGoGameBetting":
      // the dragon (ChangLong) page submits WinGo bets under the WinGo* name
      return slipBet(body, phone, codeForType(typeId, "WinGo_1M"), winGoSelections(body));
    case "WinGoGetWinTheLotteryResult":
      return env(await winTheLottery(phone, codeForType(typeId, "WinGo_1M"), body, false));
    // ---------- TrxWinGo ----------
    case "GetTRXtypeList":
      return env(
        [
          { typeID: 13, tabName: "Trx WinGo 1Min", intervalM: 1, scope: "1|10|100|1000", sort: 4 },
          { typeID: 14, tabName: "Trx WinGo 3Min", intervalM: 3, scope: "1|10|100|1000", sort: 3 },
          { typeID: 15, tabName: "Trx WinGo 5Min", intervalM: 5, scope: "1|10|100|1000", sort: 2 },
          { typeID: 16, tabName: "Trx WinGo 10Min", intervalM: 10, scope: "1|10|100|1000", sort: 1 }
        ].map((t) => ({ ...t, gamePresentation: null, betMultiple: "1|5|10|20|50|100" }))
      );
    case "GetTRXGameIssue": {
      const iss = lotteryIssue(codeForType(typeId, "TrxWinGo_1M"));
      return env({ predraw: iss, settled: [] });
    }
    case "GetTRXNoaverageEmerdList":
    case "GetTRXEmerdList": {
      const page = await lotteryResults(codeForType(typeId, "TrxWinGo_1M"), pn, ps);
      const gameslist = page.list.map((i: any) => {
        const start = String(i.startTime || fmtTime(new Date()));
        return {
          ...i,
          blockID: hex64(String(i.issueNumber)),
          blockTime: start,
          blockNumber: 0
        };
      });
      return env({
        data: { date: { serviceTime: fmtTime(new Date()) }, gameslist },
        date: { serviceTime: fmtTime(new Date()) },
        gameslist,
        list: gameslist,
        pageNo: pn,
        totalPage: page.totalPage,
        totalCount: page.totalCount
      });
    }
    case "GetTRXMyEmerdList": {
      if (!phone) return env(emptyPage());
      return env(await lotteryBets(phone, codeForType(typeId, "TrxWinGo_1M"), pn, ps));
    }
    case "GetTrxWinTheLotteryResult":
      // the TRX screen filters this payload as a list, exactly like WinGo
      return env(await winTheLottery(phone, codeForType(typeId, "TrxWinGo_1M"), body, false));
    case "GetTRXRuleByTypeId":
      return env(lotteryRule());
    case "GameTRXBetting":
      return slipBet(body, phone, codeForType(typeId, "TrxWinGo_1M"), winGoSelections(body));
    // ---------- K3 ----------
    case "GetGameK3Issue":
      return env(lotteryIssue(codeForType(typeId, "K3_1M")));
    case "GetK3NoaverageEmerdList":
    case "GetK3OneEmerd":
      return env(await lotteryResults(codeForType(typeId, "K3_1M"), pn, ps));
    case "GetMyK3EmerdList": {
      if (!phone) return env(emptyPage());
      return env(await lotteryBets(phone, codeForType(typeId, "K3_1M"), pn, ps));
    }
    case "GetK3OddsList":
      return env(numberOdds(9));
    case "GetK3TheLotteryResult":
      return env(await winTheLottery(phone, codeForType(typeId, "K3_1M"), body, true));
    case "GetK3RuleByTypeId":
      return env(lotteryRule());
    case "K3GameBetting":
      return slipBet(body, phone, codeForType(typeId, "K3_1M"), k3Selections(body));
    // ---------- 5D ----------
    case "GetGame5DIssue":
      return env(lotteryIssue(codeForType(typeId, "D5_1M")));
    case "GetNoaverage5DEmerdList":
    case "Get5DEmerdList":
    case "Get5DOneEmerd":
      return env(await lotteryResults(codeForType(typeId, "D5_1M"), pn, ps));
    case "GetMy5DEmerdList": {
      if (!phone) return env(emptyPage());
      return env(await lotteryBets(phone, codeForType(typeId, "D5_1M"), pn, ps));
    }
    case "Get5DOddsList":
      return env(numberOdds(9));
    case "GetD5TheLotteryResult":
      return env(await winTheLottery(phone, codeForType(typeId, "D5_1M"), body, true));
    case "Get5DRuleByTypeId":
      return env(lotteryRule());
    case "Game5DBetting":
      return slipBet(body, phone, codeForType(typeId, "D5_1M"), d5Selections(body));
    // ---------- Bingo18 ----------
    case "GetBinguoGameConfig":
    case "GetBingo18GameConfig":
      return env({ betAmount: [10, 50, 100, 500, 1000, 5000], betMultiplier: [1, 5, 10, 20, 50, 100] });
    case "GetGameBingo18Issue":
      return env(lotteryIssue(BINGO_CODE));
    case "GetBingo18OddsList":
      return env(bingoOdds());
    case "GetBingo18LastGameResult": {
      const cur = seqAt(BINGO_CODE, Date.now());
      await lockAutoRounds(BINGO_CODE);
      await loadAutoResults(BINGO_CODE, 2);
      const d = pickDraw(BINGO_CODE, cur - 1);
      return env({ result: d.premium, resultSum: d.sum, issueNo: issueNo(BINGO_CODE, cur - 1) });
    }
    case "GetBingo18Last50Result": {
      const cur = seqAt(BINGO_CODE, Date.now());
      await lockAutoRounds(BINGO_CODE);
      await loadAutoResults(BINGO_CODE, 55);
      const out: any[] = [];
      for (let i = 0; i < 50; i++) {
        const seq = cur - 1 - i;
        const d = pickDraw(BINGO_CODE, seq);
        const at = new Date(seq * 60000);
        out.push({
          result: d.premium,
          resultSum: d.sum,
          issueNumber: issueNo(BINGO_CODE, seq),
          issueNo: issueNo(BINGO_CODE, seq),
          startDate: fmtTime(at).slice(0, 10),
          issueEndTime: fmtTime(new Date(at.getTime() + 60000)),
          createTime: fmtTime(at)
        });
      }
      return env(out);
    }
    case "GetBingo18BetAmount":
      return env([]);
    case "GetMyBingo18HistoryBetting": {
      if (!phone) return env(emptyPage());
      return env(await lotteryBets(phone, BINGO_CODE, pn, ps));
    }
    case "Bingo18Betting": {
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const issue = String(body?.issueNumber ?? "");
      if (!issue) return { code: 1, msg: "The round is closed, please refresh", data: null };
      const groupId = Number(body?.gameType ?? 0);
      const sel = String(body?.selectType ?? "");
      if (!groupId || !sel) return { code: 1, msg: "Choose a bet first", data: null };
      const stake = Math.max(1, Math.floor(Number(body?.amount ?? 1)));
      const multiple = Math.max(1, Math.floor(Number(body?.figure ?? 1)));
      return placeSlip(phone, BINGO_CODE, issue, [{ playType: "Bingo" + groupId, playBet: sel }], stake, multiple);
    }
    // ---------- 4D ----------
    case "Get4DGameConfig":
      return env({
        betAmount: [10, 50, 100, 500, 1000, 5000],
        betMultiplier: [1, 5, 10, 20, 50, 100],
        betType: [1, 2, 3, 4, 5],
        gameType: [1, 2, 3, 4, 5]
      });
    case "GetGame4DIssue":
      return env(fourDIssues());
    case "GetGameTypeList":
      return env([{ typeId: 1, typeName: "4D" }]);
    case "Get4DOddsList": {
      const titles = ["4D", "4D Jackpot", "4D 1+3", "4D 2+2", "4D 3+1"];
      return env(
        titles.map((title, i) => ({
          playTypeId: i + 1,
          playTypeTitle: title,
          items: Array.from({ length: 10 }, (_, n) => ({
            playId: i + 1 + "_" + n,
            playTypeId: i + 1,
            betType: String(i + 1),
            odds: String([7000, 7000, 1750, 350, 1750][i]),
            title: String(n)
          }))
        }))
      );
    }
    case "Get4DGameResult":
      await loadOverrides();
      await loadAutoResults("4D", 40);
      return env(await fourDResults());
    case "Get4DGameResultByType": {
      await loadOverrides();
      await loadAutoResults("4D", 40);
      const all = await fourDResults();
      const wantType = Number(body?.type ?? body?.typeId ?? 0);
      const wantDate = String(body?.date ?? "").slice(0, 10);
      const hit =
        all.find((r) => (!wantType || r.type === wantType) && (!wantDate || r.date === wantDate)) || all[0];
      return env(hit || {});
    }
    case "GetMy4DHistoryBetting": {
      if (!phone) return env(emptyPage());
      return env(await lotteryBets(phone, "4D", pn, ps));
    }
    case "D4GameBetting": {
      if (!phone) return { code: 4, msg: "token expired", data: null };
      const issues: string[] = Array.isArray(body?.issueNumber)
        ? body.issueNumber
        : [body?.issueNumber].filter(Boolean);
      if (!issues.length) return { code: 1, msg: "The round is closed, please refresh", data: null };
      const stake = Math.max(1, Math.floor(Number(body?.amount ?? 1)));
      const multiple = Math.max(1, Math.floor(Number(body?.multiple ?? 1)));
      const betPay = Number(body?.gameType ?? 1);
      const content = String(body?.betContent ?? "");
      for (const issue of issues) {
        const res = await placeSlip(phone, "4D", String(issue), [{ playType: "4DPay" + betPay, playBet: content }], stake, multiple);
        if (res.code !== 0) return res;
      }
      return env({ placed: true, balance: (await getUser(phone)).amount });
    }
    case "D4GameCancelOrder":
      return env({ cancelled: true });
    case "GetLotteryRankList":
    case "GetUserRankList": {
      const daily: any = await lotteryWinners("WinGo_1M");
      return env({ list: daily.list, totalCount: daily.list.length, totalPage: 1, pageNo: 1 });
    }
    case "GetLotteryResult7Day": {
      const cur = seqAt(BINGO_CODE, Date.now());
      const out: any[] = [];
      const days = 7;
      const perDay = 288; // every 5th one-minute draw keeps the trend table light
      for (let i = 0; i < days * perDay; i += 1) {
        const seq = cur - 1 - i * 5;
        const d = drawFor(BINGO_CODE, seq);
        const at = new Date(seq * 60000);
        out.push({
          result: d.premium,
          resultSum: d.sum,
          issueNo: issueNo(BINGO_CODE, seq),
          issueNumber: issueNo(BINGO_CODE, seq),
          startDate: fmtTime(at).slice(0, 10),
          issueEndTime: fmtTime(new Date(at.getTime() + 60000)),
          createTime: fmtTime(at)
        });
      }
      return env(out);
    }
    case "GetTrendstatistics": {
      const cur = seqAt(BINGO_CODE, Date.now());
      await loadAutoResults(BINGO_CODE, 505);
      const draws: any[] = [];
      const n = 500;
      for (let i = 1; i <= n; i++) {
        const d = pickDraw(BINGO_CODE, cur - i);
        draws.push({ sum: d.sum, digits: d.digits });
      }
      const sums = Array.from({ length: 16 }, (_, i) => i + 3);
      const counts: Record<number, number> = {};
      const sinceSum: Record<number, number> = {};
      const pairCount: Record<number, number> = {};
      const pairSince: Record<number, number> = {};
      const tripCount: Record<number, number> = {};
      for (const s of sums) {
        counts[s] = 0;
        sinceSum[s] = -1;
      }
      for (let d = 1; d <= 6; d++) {
        pairCount[d] = 0;
        pairSince[d] = -1;
        tripCount[d] = 0;
      }
      draws.forEach((d, idx) => {
        counts[d.sum] = (counts[d.sum] || 0) + 1;
        if (sinceSum[d.sum] < 0) sinceSum[d.sum] = idx;
        const tally: Record<number, number> = {};
        for (const x of d.digits) tally[x] = (tally[x] || 0) + 1;
        for (let face = 1; face <= 6; face++) {
          if (tally[face] >= 2) {
            pairCount[face] += 1;
            if (pairSince[face] < 0) pairSince[face] = idx;
          }
          if (tally[face] === 3) tripCount[face] += 1;
        }
      });
      const resultSumTrend = sums.map((s) => ({
        number: s,
        avgCount: counts[s],
        openCount: counts[s],
        notOpenCount: sinceSum[s] < 0 ? n : sinceSum[s]
      }));
      const smallCount = draws.filter((d) => d.sum <= 9).length;
      const bigCount = draws.filter((d) => d.sum >= 12).length;
      const equalCount = n - smallCount - bigCount;
      const twoSameTrend = [1, 2, 3, 4, 5, 6].map((f) => ({
        number: f,
        openCount: pairCount[f],
        avgCount: pairCount[f],
        notOpenCount: pairSince[f] < 0 ? n : pairSince[f]
      }));
      const threeSameTrend = [1, 2, 3, 4, 5, 6].map((f) => ({
        number: f,
        openCount: tripCount[f],
        avgCount: tripCount[f],
        notOpenCount: n
      }));
      return env({
        resultSumTrend,
        smallAndBigTrend: { bigCount, smallCount, equalCount, drawnCount: equalCount },
        twoSameTrend,
        threeSameTrend,
        trendList: resultSumTrend
      });
    }
    default:
      return env({});
  }
}

// ---------------- cashier wallet API (/ar-wallet/*) ----------------
// The in-app wallet pages (ArUpi pay, voucher uploads, C2C withdraw) talk to a
// separate "cashier" service whose envelope differs from the main API:
// success is {code:"1", data}, a refusal is {code:"0", msg}. Every call carries
// `token`, which for these pages is the order number the page was opened with
// (the client stores it in localStorage as ar_p_t before it navigates).
const FILE_BASE = SITE + "/ar-wallet/file";
// CryptoJS key used by the page: AES.decrypt(cipher, Utf8.parse(key), {mode:ECB,padding:Pkcs7})
const ARUPI_AES_KEY = "c4d9e1b54a0c4d3681b98d3f54c0a8e7";
// a C2C withdrawal order is "live" until it reaches one of the terminal states
const ARUPI_CANCEL_REASONS = [
  { id: 1, reasonId: 1, reason: "I don't want to pay any more" },
  { id: 2, reasonId: 2, reason: "The transfer failed" },
  { id: 3, reasonId: 3, reason: "The amount is too large" },
  { id: 4, reasonId: 4, reason: "Other" }
];
function cashierOk(data: any): any {
  return { code: "1", msg: "Succeed", data };
}
function cashierErr(msg: string, code = "0"): any {
  return { code, msg, data: null };
}
function bytesHex(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i++) s += b[i].toString(16).padStart(2, "0");
  return s;
}
function hexBytes(h: string): Uint8Array {
  const s = String(h || "").replace(/^\\x/, "");
  const out = new Uint8Array(Math.floor(s.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return out;
}
// AES-256-ECB + PKCS7, base64 — exactly what the page's CryptoJS decryptor eats.
// WebCrypto has no ECB mode, but one CBC call per 16-byte block with a zero IV
// and the block's own input is ECB: take the first 16 bytes of each result.
async function aesEncryptB64(plain: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(ARUPI_AES_KEY),
    { name: "AES-CBC" },
    false,
    ["encrypt"]
  );
  const data = new TextEncoder().encode(plain);
  const pad = 16 - (data.length % 16);
  const buf = new Uint8Array(data.length + pad);
  buf.set(data);
  buf.fill(pad, data.length);
  const out = new Uint8Array(buf.length);
  const iv = new Uint8Array(16);
  for (let off = 0; off < buf.length; off += 16) {
    const enc = new Uint8Array(
      await crypto.subtle.encrypt({ name: "AES-CBC", iv }, key, buf.subarray(off, off + 16))
    );
    out.set(enc.subarray(0, 16), off);
  }
  let bin = "";
  for (let i = 0; i < out.length; i++) bin += String.fromCharCode(out[i]);
  return btoa(bin);
}
// deposit state as the ArUpi page reads it: 0 pending, 2 paid, 3 failed
function arUpiOrderStatus(state: any): string {
  const s = Number(state);
  return s === 1 ? "2" : s === 0 ? "0" : "3";
}
async function depositByOrderNo(token: string) {
  const t = String(token || "").trim();
  if (!t) return null;
  const { data } = await sb.from("g21_deposits").select("*").eq("order_no", t).maybeSingle();
  return data || null;
}
// one UTR can settle exactly one deposit: the partial unique index backs this up
async function utrAlreadyUsed(utr: string, exceptId: number): Promise<boolean> {
  const u = String(utr || "").trim().toUpperCase();
  if (!u) return false;
  const { data } = await sb
    .from("g21_deposits")
    .select("id")
    .neq("state", 6)
    .neq("id", Number(exceptId) || 0)
    .ilike("utr", u)
    .limit(1);
  return !!(data && data.length);
}
function arUpiInfoView(row: any): any {
  const created = new Date(row.created_at);
  const left = Math.max(0, Math.floor((created.getTime() + PENDING_WINDOW_MS - Date.now()) / 1000));
  const payId = Number(row.pay_id);
  const orderNo = String(row.order_no || "RC" + row.id);
  const amount = Number(row.amount || 0);
  return {
    merchantCode: "AR048",
    merchantName: "21 Clubs",
    paymentExpireTime: left,
    amount,
    merchantOrder: orderNo,
    platformOrder: orderNo,
    buyOrderNo: orderNo,
    sellOrderNo: orderNo,
    chOrderNo: orderNo,
    createTime: fmtTime(created),
    memberId: String(row.phone || ""),
    externalMemberId: String(row.phone || ""),
    returnUrl: SITE + "/#/main",
    orderStatus: arUpiOrderStatus(row.state),
    upiId: upiVpaOf(payId),
    utr: String(row.utr || ""),
    // amounts of 2000+ get a copy button next to the UPI id (hide 0 == show)
    hideUpiCopyButton: amount >= 2000 ? 0 : 1,
    randomCode: orderNo,
    isPhonepeWakeUp: 0,
    randomAmount: 0,
    tid: orderNo
  };
}
// an expired unpaid order stops holding the channel: it fails like the main site
async function expirePendingDeposit(row: any): Promise<any> {
  if (!row || Number(row.state) !== 0) return row;
  // a reported payment is under review: never expire it into "Failed"
  if (row.proof_at) return row;
  const created = new Date(row.created_at).getTime();
  if (Date.now() < created + PENDING_WINDOW_MS) return row;
  await sb.from("g21_deposits").update({ state: 2 }).eq("id", Number(row.id)).eq("state", 0);
  return { ...row, state: 2 };
}
async function arUpiPageInfo(token: string): Promise<any> {
  const row = await depositByOrderNo(token);
  if (!row) return cashierErr("Order not found");
  const live = await expirePendingDeposit(row);
  return cashierOk(await aesEncryptB64(JSON.stringify(arUpiInfoView(live))));
}
async function arUpiStatus(body: any): Promise<any> {
  const row = await depositByOrderNo(String(body?.token || ""));
  if (!row) return cashierErr("Order not found");
  return cashierOk({
    orderStatus: arUpiOrderStatus(row.state),
    utr: String(row.utr || ""),
    orderNo: String(row.order_no || ""),
    amount: Number(row.amount || 0),
    syncNotifyAddress: ""
  });
}
async function arUpiSubUtr(body: any): Promise<any> {
  const row = await depositByOrderNo(String(body?.token || ""));
  if (!row) return cashierErr("Order not found");
  const utr = String(body?.utr ?? "").trim().toUpperCase();
  if (utr.length < 12) return cashierErr("formatIncorrect");
  if (await utrAlreadyUsed(utr, Number(row.id))) return cashierErr("UTR already used");
  // record the reference only: the order stays "To Be Paid" for review and the
  // operator approves it in the panel before the wallet is credited
  const res: any = await submitDepositProof(String(row.phone || ""), String(row.order_no || ""), utr, "utr");
  if (res.code !== 0) return cashierErr(res.msg || "Payment failed");
  return cashierOk({ success: true, orderNo: row.order_no, utr, review: true });
}
async function arUpiWithoutUtr(body: any): Promise<any> {
  const row = await depositByOrderNo(String(body?.token || ""));
  if (!row) return cashierErr("Order not found");
  // "I have paid" also waits for the operator: nothing is credited here
  const res: any = await submitDepositProof(String(row.phone || ""), String(row.order_no || ""), "", "no-utr");
  if (res.code !== 0) return cashierErr(res.msg || "Payment failed");
  return cashierOk({ success: true, orderNo: row.order_no, review: true });
}
async function arUpiNoPay(body: any): Promise<any> {
  const row = await depositByOrderNo(String(body?.token || ""));
  if (!row) return cashierErr("Order not found");
  await cancelDeposit(String(row.phone || ""), String(row.order_no || ""));
  return cashierOk(true);
}
// the cashier's file store: generateFileUrl hands out a PUT target under this
// same function, so uploads never need third-party storage or CORS hoops
async function arWalletRoute(req: Request, u: URL, path: string): Promise<Response | null> {
  const sub = path.slice("/ar-wallet".length);
  const method = req.method.toUpperCase();
  const isFile = sub.indexOf("/file/") === 0;
  let body: any = {};
  // file bodies are raw bytes: only the JSON endpoints get parsed
  if (method === "POST" && !isFile) body = await req.json().catch(() => ({}));
  const token = String(body?.token ?? u.searchParams.get("token") ?? "");
  if (sub === "/health") return json({ status: "ok", service: "cashier" });
  if (sub === "/v4/apiCenter/generateFileUrl") {
    const objectName = String(body?.objectName || "").replace(/[^A-Za-z0-9._-]/g, "");
    if (!objectName) return json(cashierErr("objectName required"));
    return json(
      cashierOk({
        baseUrl: FILE_BASE,
        signedUrl: FILE_BASE + "/" + encodeURIComponent(objectName),
        objectName,
        contentType: String(body?.contentType || "application/octet-stream")
      })
    );
  }
  if (sub.indexOf("/file/") === 0) {
    const name = decodeURIComponent(sub.slice("/file/".length));
    if (!/^[A-Za-z0-9._-]{1,180}$/.test(name)) return json({ code: 1, msg: "bad name" }, 400);
    if (method === "PUT" || method === "POST") {
      const buf = new Uint8Array(await req.arrayBuffer());
      const ct = String(req.headers.get("content-type") || "application/octet-stream").split(";")[0];
      const { error } = await sb.from("g21_files").upsert(
        {
          object_name: name,
          content_type: ct,
          data: "\\x" + bytesHex(buf),
          updated_at: new Date().toISOString()
        },
        { onConflict: "object_name" }
      );
      if (error) return json({ code: 1, msg: error.message }, 500);
      return json({ code: "1", msg: "Succeed", data: { src: name, objectName: name } });
    }
    const { data } = await sb
      .from("g21_files")
      .select("content_type, data")
      .eq("object_name", name)
      .maybeSingle();
    if (!data)
      return new Response("", {
        status: 302,
        headers: {
          Location: "https://ossimg.91admin123admin.com/" + name,
          "Cache-Control": "no-store"
        }
      });
    const bytes = hexBytes(String((data as any).data || ""));
    return new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": String((data as any).content_type || "application/octet-stream"),
        "Cache-Control": "public, max-age=31536000",
        "Access-Control-Allow-Origin": "*"
      }
    });
  }
  switch (sub) {
    case "/v4/apiCenter/fetchThirdPartyRechargePageInfoEncryption":
      return json(await arUpiPageInfo(token));
    case "/v4/apiCenter/status":
      return json(await arUpiStatus(body));
    case "/v4/apiCenter/subUtr":
      return json(await arUpiSubUtr(body));
    case "/v4/apiCenter/payWithoutUtr":
      return json(await arUpiWithoutUtr(body));
    case "/v4/apiCenter/noPay":
      return json(await arUpiNoPay(body));
    case "/v4/apiCenter/onPaymentPageExit":
      return json(cashierOk(true));
    case "/v4/apiCenter/cancellationReasonList":
      return json(cashierOk(ARUPI_CANCEL_REASONS));
    case "/v4/apiCenter/subForWakeUp":
      return json(cashierOk(true));
    case "/signUp/getCurrentCustomerServiceSystem":
      return json(cashierOk({ serviceSystemUrl: SITE + "/#/main" }));
    case "/domainConfig/markAbnormalDomains":
      return json(cashierOk(true));
    case "/v4/apiCenter/rechargeAppealExist":
      return json(cashierOk({ exist: false, hasPendingAppealOrder: 0 }));
    case "/v4/apiCenter/submitRechargeAppeal":
      return json(cashierOk(true));
    case "/v4/apiCenter/getBanks/forBuyAppeal":
      return json(cashierOk([]));
    case "/v4/apiCenter/sendOtp":
      return json(cashierOk(true));
    case "/v4/apiCenter/verifyOtp":
      return json(cashierOk(true));
    case "/v4/apiCenter/confirmPayment":
      return json(cashierOk(true));
  }
  return null;
}

// ---------------- C2C withdrawals ----------------
// in999nn models a withdrawal as a C2C order the user confirms once the money
// lands. States: 0 review, 1 confirming, 2 out of date, 3 complaint,
// 4 completed, 5 failed, 6 cancelled, 7 rejected, 8 success, 9 overdue
// confirmation, 10 expired, 11/12 matching, 13 to be paid, 14 wrong amount.
function c2cHeadTimes(w: any) {
  const created = new Date(w.created_at);
  const service = w.service_time ? new Date(w.service_time) : created;
  return {
    created,
    service,
    confirmEnd: w.confrim_end_time ? new Date(w.confrim_end_time) : new Date(service.getTime() + 30 * 60000),
    matchOut: w.match_out_time ? new Date(w.match_out_time) : new Date(service.getTime() + 5 * 60000),
    auditEnd: w.audit_end_time ? new Date(w.audit_end_time) : service
  };
}
function c2cDetailView(w: any): any {
  const t = c2cHeadTimes(w);
  const state = Number(w.state);
  const remark = String(w.remark || "");
  return {
    id: Number(w.id),
    orderNo: String(w.order_no || ""),
    type: Number(w.withdraw_type) || 20,
    withdrawID: Number(w.withdraw_type) || 20,
    withdrawName: "UPI",
    orderAmount: Number(w.amount || 0),
    amount: Number(w.amount || 0),
    realAmount: Number(w.real_amount ?? w.amount ?? 0),
    discountAmount: 0,
    serviceAmount: 0,
    state,
    orderStatus: state,
    isAppealCompleted: !!w.is_appeal_completed,
    cancelReasonId: Number(w.cancel_reason_id || 0),
    // states 6/7 print these two lines under the (blank) header
    reasonText: remark,
    remark: "",
    transactionNo: String(w.utr || ""),
    utr: String(w.utr || ""),
    sellerAccountNo: String(w.seller_account_no || ""),
    createTime: fmtTime(t.created),
    serviceTime: fmtTime(t.service),
    confrimEndTime: fmtTime(t.confirmEnd),
    matchOutTime: fmtTime(t.matchOut),
    auditEndTime: fmtTime(t.auditEnd),
    rechargeFinishTime: w.recharge_finish_time ? fmtTime(new Date(w.recharge_finish_time)) : "",
    lastUpdateTime: w.last_update_time ? fmtTime(new Date(w.last_update_time)) : fmtTime(t.created),
    ossUrls: String(w.oss_urls || ""),
    rechargeOssUrls: "",
    matchTimeMinutes: 5,
    currency: "INR"
  };
}
async function c2cOrder(orderNo: string, phone: string | null) {
  const on = String(orderNo || "").trim();
  if (!on) return null;
  const q = sb.from("g21_withdrawals").select("*").eq("order_no", on);
  const { data } = phone ? await q.eq("phone", phone).maybeSingle() : await q.maybeSingle();
  return data || null;
}
async function c2cSet(orderNo: string, phone: string | null, patch: any) {
  const on = String(orderNo || "").trim();
  if (!on) return false;
  const q = sb.from("g21_withdrawals").update({ ...patch, last_update_time: new Date().toISOString() }).eq("order_no", on);
  const { data, error } = phone ? await q.eq("phone", phone).select("id") : await q.select("id");
  return !error && !!(data && data.length);
}
// money left the wallet when the request was made, so a failed or cancelled
// order has to return it exactly once
async function refundWithdrawalRow(w: any) {
  if (!w || (w as any).refunded_at) return false;
  const amt = Number((w as any).amount || 0);
  if (!(amt > 0)) return false;
  await sb.rpc("g21_credit", { p_phone: String((w as any).phone), p_amount: amt });
  await sb.from("g21_withdrawals").update({ refunded_at: new Date().toISOString() }).eq("id", Number((w as any).id));
  return true;
}
async function firstUpiAccount(phone: string, bid?: any) {
  const { data } = await sb
    .from("g21_withdraw_accounts")
    .select("*")
    .eq("phone", phone)
    .order("id", { ascending: false });
  const rows = ((data || []) as any[]).filter((a) => String(a.kind || "").toLowerCase().indexOf("upi") >= 0);
  const want = Number(bid || 0);
  // the sheet sends the card the user picked; without one the newest UPI wins
  const a = (want ? rows.find((r) => Number(r.id) === want) : null) || (rows[0] as any);
  if (!a) return null;
  const p = a.payload || {};
  return {
    id: Number(a.id),
    upiAccount: String(p.accountno || p.accountNo || p.upiAccount || p.cardNo || ""),
    upiName: String(p.beneficiaryname || p.beneficiaryName || p.name || p.userName || "")
  };
}
// NewSetWithdrawal for the C2C channel (type 20): up to three orders may sit
// unpaid at once, wallet debited up front, the very same contract the page's
// dialog expects
async function newC2cWithdrawal(phone: string, body: any): Promise<any> {
  if ((await pendingWithdrawCount(phone, 20)) >= WITHDRAW_MAX_PENDING)
    return {
      code: 1,
      msgCode: 280,
      msg:
        "You already have " + WITHDRAW_MAX_PENDING +
        " withdrawal requests waiting for approval — wait for one to be approved or rejected",
      data: null
    };
  const amount = Math.floor(Number(body?.amount || body?.money || 0));
  const c2cLim = withdrawLimitFor(20);
  if (!(amount > 0)) return { code: 1, msg: "Enter a valid amount", data: null };
  if (amount < c2cLim.min)
    return { code: 1, msg: "The minimum withdrawal is " + c2cLim.min, data: null };
  if (amount > c2cLim.max)
    return { code: 1, msg: "The maximum withdrawal is " + c2cLim.max, data: null };
  const me = await getUser(phone);
  const bal = Number((me as any)?.amount || 0);
  if (amount > bal) return { code: 1, msg: "Insufficient balance", data: null };
  if ((await todayWithdrawCount(phone, 20)) >= WITHDRAW_DAILY_PER_CHANNEL)
    return {
      code: 1,
      msgCode: 1029,
      msg: "The number of withdrawals has reached the limit today, please come back tomorrow",
      data: null
    };
  // drawn-out orders were validated above; the turnover gate still applies
  const gate = await betGateInfo(phone);
  if (gate.owed > 0) return { code: 1, msgCode: 1031, msg: betGateMsg(gate.owed), data: null };
  const pass = String(body?.pwd ?? body?.password ?? "");
  if (!pass) return { code: 1, msg: "Please enter password", data: null };
  if (!(await verifyLoginPassword(phone, pass)))
    return { code: 1, msg: "Incorrect password", data: null };
  const upi = await firstUpiAccount(phone, body?.bid || body?.cardId || body?.account);
  if (!upi)
    return {
      code: 1,
      msgCode: 1009,
      msg: "Please bind a UPI account first",
      data: null
    };
  const upd = await sb
    .from("g21_wallets")
    .update({ balance: bal - amount, updated_at: new Date().toISOString() })
    .eq("phone", phone)
    .eq("balance", bal)
    .select("phone");
  if (!upd.data || !upd.data.length)
    return { code: 1, msg: "Balance changed, please try again", data: null };
  const now = new Date();
  const p2 = (n: number) => String(n).padStart(2, "0");
  const stamp =
    String(now.getFullYear()) + p2(now.getMonth() + 1) + p2(now.getDate()) +
    p2(now.getHours()) + p2(now.getMinutes()) + p2(now.getSeconds());
  const orderNo = "WD" + stamp + Math.random().toString(36).slice(2, 12).toUpperCase();
  const ins: any = await sb
    .from("g21_withdrawals")
    .insert({
      phone,
      amount,
      withdraw_type: 20,
      account: String(upi.id),
      order_no: orderNo,
      state: 0,
      utr: "",
      remark: "",
      seller_account_no: upi.upiAccount,
      service_time: now.toISOString(),
      confrim_end_time: new Date(now.getTime() + 30 * 60000).toISOString(),
      match_out_time: new Date(now.getTime() + 5 * 60000).toISOString(),
      audit_end_time: now.toISOString(),
      last_update_time: now.toISOString()
    })
    .select("id, order_no")
    .single();
  if (ins.error) {
    // put the money back if the row could not be written
    await sb.rpc("g21_credit", { p_phone: phone, p_amount: amount });
    return { code: 1, msg: "DB: " + ins.error.message, data: null };
  }
  return {
    code: 0,
    msg: "Succeed",
    msgCode: 0,
    data: orderNo,
    serviceNowTime: fmtTime(now)
  };
}
// the history list under the C2C sheet: only the C2C channel's orders
async function c2cRecordPage(phone: string, body: any) {
  const pageNo = Math.max(1, Number(body?.pageNo || 1));
  const pageSize = Math.max(1, Number(body?.pageSize || 10));
  const { data, count } = await sb
    .from("g21_withdrawals")
    .select("*", { count: "exact" })
    .eq("phone", phone)
    .eq("withdraw_type", 20)
    .order("id", { ascending: false })
    .range((pageNo - 1) * pageSize, pageNo * pageSize - 1);
  return {
    list: ((data || []) as any[]).map((w: any) => c2cDetailView(w)),
    pageNo,
    totalPage: Math.max(1, Math.ceil((count || 0) / pageSize)),
    totalCount: count || 0
  };
}
function uploadNameFor(file: File, kind: "image" | "video"): string {
  const raw = String((file as any).name || "");
  const named = (raw.match(/\.([A-Za-z0-9]{1,6})$/) || [])[1] || "";
  const byType = String(file.type || "").split("/")[1] || "";
  const ext = (named || byType || (kind === "video" ? "mp4" : "jpg")).toLowerCase().replace(/[^a-z0-9]/g, "");
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10) + "." + (ext || "bin");
}
// UploadImage / UploadVideo: multipart field "files", rows land in g21_files,
// the response feeds the voucher picker (src = object name, ossHttp = base)
async function webapiUpload(m: string, req: Request): Promise<any> {
  let fd: FormData | null = null;
  try {
    fd = await req.formData();
  } catch {
    return { code: 1, msg: "bad upload", data: null };
  }
  const files = ((fd.getAll("files") || []) as any[]).filter(
    (f) => f && typeof f !== "string" && typeof f.arrayBuffer === "function"
  ) as File[];
  if (!files.length) return { code: 1, msg: "no files", data: null };
  const kind: "image" | "video" = m === "UploadVideo" ? "video" : "image";
  const out: any[] = [];
  for (const f of files) {
    const buf = new Uint8Array(await f.arrayBuffer());
    if (buf.length > 60 * 1024 * 1024)
      return { code: 1, msg: "The video must be less than 50MB", data: null };
    const name = uploadNameFor(f, kind);
    const { error } = await sb.from("g21_files").insert({
      object_name: name,
      content_type: f.type || "application/octet-stream",
      data: "\\x" + bytesHex(buf)
    });
    if (error) return { code: 1, msg: error.message, data: null };
    out.push({
      src: name,
      ossHttp: FILE_BASE,
      objectName: name,
      objectSuffix: name.split(".").pop() || "",
      fileName: String((f as any).name || "")
    });
  }
  return env(out);
}
// webapi calls that the main switch cannot answer on its own (multipart +
// the C2C withdrawal page). Returns null when the call is not one of them.
async function webapiSpecial(
  m: string,
  ctx: { req: Request; phone: string | null; body: any; multipart: boolean }
): Promise<any | null> {
  const phone = ctx.phone;
  const body = ctx.body || {};
  if (ctx.multipart && (m === "UploadImage" || m === "UploadVideo")) return await webapiUpload(m, ctx.req);
  if (m === "UploadImage" || m === "UploadVideo") return await webapiUpload(m, ctx.req);
  if (m === "GetC2CWithdrawOrderDetail") {
    if (!phone) return { code: 4, msg: "token expired", data: null };
    const w = await c2cOrder(String(body?.orderNo || ""), phone);
    if (!w) return { code: 1, msg: "Order not found", data: null };
    return env(c2cDetailView(w));
  }
  if (m === "C2CWithdrawConfirm") {
    if (!phone) return { code: 4, msg: "token expired", data: null };
    const w = await c2cOrder(String(body?.orderNo || ""), phone);
    if (!w) return { code: 1, msg: "Order not found", data: null };
    if (![1, 9, 3].includes(Number(w.state)))
      return { code: 1, msg: "This order is not waiting for confirmation", data: null };
    const ok = await c2cSet(String(w.order_no), phone, {
      state: 4,
      recharge_finish_time: new Date().toISOString(),
      is_appeal_completed: 1
    });
    return ok ? env(true) : { code: 1, msg: "Could not confirm the order", data: null };
  }
  if (m === "C2CWithdrawAppeal") {
    if (!phone) return { code: 4, msg: "token expired", data: null };
    const w = await c2cOrder(String(body?.orderNo || ""), phone);
    if (!w) return { code: 1, msg: "Order not found", data: null };
    if ([4, 6, 7].includes(Number(w.state)))
      return { code: 1, msg: "This order can no longer be appealed", data: null };
    const ok = await c2cSet(String(w.order_no), phone, {
      state: 3,
      remark: String(body?.reason || "Complaint submitted"),
      cancel_reason_id: Number(body?.reasonId || 0) || null
    });
    return ok ? env(true) : { code: 1, msg: "Could not submit the appeal", data: null };
  }
  if (m === "C2CWithdrawRematch") {
    if (!phone) return { code: 4, msg: "token expired", data: null };
    const w = await c2cOrder(String(body?.orderNo || ""), phone);
    if (!w) return { code: 1, msg: "Order not found", data: null };
    const now = new Date();
    const ok = await c2cSet(String(w.order_no), phone, {
      state: 11,
      audit_end_time: now.toISOString(),
      service_time: now.toISOString(),
      match_out_time: new Date(now.getTime() + 5 * 60000).toISOString()
    });
    return ok ? env(true) : { code: 1, msg: "Could not restart the match", data: null };
  }
  if (m === "C2CWithdrawalCancel") {
    if (!phone) return { code: 4, msg: "token expired", data: null };
    const w = await c2cOrder(String(body?.orderNo || ""), phone);
    if (!w) return { code: 1, msg: "Order not found", data: null };
    if ([4, 6, 7].includes(Number(w.state)))
      return { code: 1, msg: "This order can no longer be cancelled", data: null };
    const reason = String(body?.cancelReason || body?.reason || "Cancelled by the user");
    const ok = await c2cSet(String(w.order_no), phone, { state: 6, remark: reason });
    if (ok) await refundWithdrawalRow(w);
    return ok ? env(true) : { code: 1, msg: "Could not cancel the order", data: null };
  }
  if (m === "C2CWithdrawOrderAmountError") {
    if (!phone) return { code: 4, msg: "token expired", data: null };
    const w = await c2cOrder(String(body?.orderNo || ""), phone);
    if (!w) return { code: 1, msg: "Order not found", data: null };
    const real = Number(body?.realAmount || 0);
    if (!(real > 0)) return { code: 1, msgCode: 281, msg: "Amount must be greater than 0", data: null };
    const urls = Array.isArray(body?.ossUrls) ? body.ossUrls : [];
    if (!urls.length) return { code: 1, msgCode: 281, msg: "Please upload pictures", data: null };
    const ok = await c2cSet(String(w.order_no), phone, {
      state: 14,
      real_amount: real,
      oss_urls: JSON.stringify(urls)
    });
    return ok ? env(true) : { code: 1, msg: "Could not submit the request", data: null };
  }
  if (m === "GetC2CWithdrawRecord") {
    if (!phone) return env({ list: [], pageNo: 1, totalPage: 1, totalCount: 0 });
    return env(await c2cRecordPage(phone, body));
  }
  return null;
}

// ---------------- server ----------------
// ---------------- admin site (21clubsadmin) ----------------
// the standalone operator panel: its own user table, its own session tokens,
// nothing in URLs. Two roles: "admin" runs day-to-day (users, deposits,
// withdrawals, bets, transfer/transfers, requests, settings read) and "owner"
// - the admin of the admins - may also create and retire admin accounts,
// set site settings and force custom lottery results.
const ADMIN_PBKDF2_ITERATIONS = 150000;
const ADMIN_SESSION_MS = 24 * 3600 * 1000;
function bytesToHex(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i++) s += b[i].toString(16).padStart(2, "0");
  return s;
}
function hexToBytes(h: string): Uint8Array {
  const b = new Uint8Array(h.length / 2);
  for (let i = 0; i < b.length; i++) b[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return b;
}
async function adminPasswordBits(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", iterations: ADMIN_PBKDF2_ITERATIONS, salt: hexToBytes(saltHex) },
    key,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}
async function adminUserByUsername(username: string) {
  const { data, error } = await sb
    .from("g21_admin_users")
    .select("id, username, salt, pass_hash, role, active")
    .eq("username", username)
    .maybeSingle();
  if (error) return { __err: error.message };
  return data as any;
}
async function adminSessionFrom(req: Request): Promise<{ username: string; role: string } | null> {
  const token = String(req.headers.get("x-admin-token") || "");
  if (token.length < 16) return null;
  const { data } = await sb
    .from("g21_admin_tokens")
    .select("token, username, role, expires_at")
    .eq("token", token)
    .maybeSingle();
  const t = data as any;
  if (!t) return null;
  if (new Date(t.expires_at).getTime() < Date.now()) {
    await sb.from("g21_admin_tokens").delete().eq("token", token);
    return null;
  }
  // sliding: a live session stays valid until 24 h without any request
  await sb
    .from("g21_admin_tokens")
    .update({
      expires_at: new Date(Date.now() + ADMIN_SESSION_MS).toISOString(),
      last_used_at: new Date().toISOString()
    })
    .eq("token", token);
  return { username: t.username, role: t.role };
}
async function adminsite(path: string, req: Request): Promise<any> {
  const act = path.slice("/api/adminsite/".length).replace(/\/$/, "");
  const body: any = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const ok = (data: any) => ({ code: 0, msg: "Succeed", data, serviceTime: Date.now() });
  const bad = (msg: string, code = 1) => ({ code, msg, data: null, serviceTime: Date.now() });

  if (act === "login") {
    const username = String(body.username || "").trim();
    const password = String(body.password || "");
    if (!username || !password) return bad("username and password are required");
    const u = await adminUserByUsername(username);
    if ((u as any)?.__err) return bad("service temporarily unavailable, try again", 2);
    if (!u || !u.active) return bad("Invalid username or password", 4);
    let hash = "";
    try {
      hash = await adminPasswordBits(password, u.salt);
    } catch {
      hash = "";
    }
    if (!hash || hash !== u.pass_hash) return bad("Invalid username or password", 4);
    const token = (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, "");
    const now = new Date();
    // one live session per panel account: the upsert replaces the previous
    // token, so signing in on a new phone closes the old one immediately
    await sb.from("g21_admin_tokens").upsert(
      {
        token,
        username: u.username,
        role: u.role,
        expires_at: new Date(now.getTime() + ADMIN_SESSION_MS).toISOString(),
        last_used_at: now
      },
      { onConflict: "username" }
    );
    await sb.from("g21_admin_users").update({ last_login_at: now }).eq("id", Number(u.id));
    return ok({ token, username: u.username, role: u.role, expiresAt: now.getTime() + ADMIN_SESSION_MS });
  }

  // the link mailed to the owner lands here: the token alone authorises the
  // swap, it is single-use, and the hash was fixed when the request was made
  if (act === "password/verify") {
    const token = String(body.token || "").trim();
    if (!/^[a-f0-9]{32,96}$/.test(token)) return bad("this link is not valid");
    const { data: row } = await sb
      .from("g21_admin_password_changes")
      .select("id, username, salt, pass_hash, created_at")
      .eq("token", token)
      .is("used_at", null)
      .maybeSingle();
    if (!row) return bad("this link was already used or replaced — ask for a new one");
    if (Date.now() - new Date((row as any).created_at).getTime() > 60 * 60 * 1000)
      return bad("this link has expired — ask for a new one");
    const username = String((row as any).username);
    const { error } = await sb
      .from("g21_admin_users")
      .update({ pass_hash: String((row as any).pass_hash), salt: String((row as any).salt) })
      .eq("username", username);
    if (error) return bad(error.message);
    await sb
      .from("g21_admin_password_changes")
      .update({ used_at: new Date().toISOString() })
      .eq("id", Number((row as any).id));
    // the old password stops working at once, and any other pending link for
    // this account dies with it
    await sb.from("g21_admin_password_changes").delete().eq("username", username);
    await sb.from("g21_admin_tokens").delete().eq("username", username);
    return ok({ username, changed: true });
  }

  const me = await adminSessionFrom(req);
  if (!me) return bad("token expired", 4);

  // owner account names, so an admin's histories can skip the rows the owner
  // processed: nothing in the panel should point at the owner account
  let ownerNamesCache: string[] | null = null;
  const ownerNames = async () => {
    if (me.role === "owner") return [] as string[];
    if (!ownerNamesCache) {
      const { data } = await sb.from("g21_admin_users").select("username").eq("role", "owner");
      ownerNamesCache = ((data || []) as any[]).map((u) => String(u.username));
    }
    return ownerNamesCache;
  };
  const excludeOwnerRows = (f: any, col: string, names: string[]) => {
    if (!names.length) return f;
    if (names.length === 1) return f.neq(col, names[0]);
    return f.not(col, "in.(" + names.map((n) => n.replace(/[(),|]/g, "")).join("|") + ")");
  };

  // players the owner hid: fully invisible to admin-role sessions, and
  // unmodifiable by them — an admin gets the same "not found" as if the
  // player never existed. The owner sees everything and manages the list.
  let hiddenCache: string[] | null = null;
  const hiddenPhones = async () => {
    if (me.role === "owner") return [] as string[];
    if (!hiddenCache) {
      const { data } = await sb.from("g21_hidden_players").select("phone");
      hiddenCache = ((data || []) as any[]).map((u) => String(u.phone));
    }
    return hiddenCache;
  };
  const hiddenNot = (f: any, hidden: string[], col = "phone") =>
    hidden.length
      ? f.not(col, "in.(" + hidden.map((n) => n.replace(/[(),|]/g, "")).join("|") + ")")
      : f;
  const rejectIfHidden = async (phone: string) => {
    const hidden = await hiddenPhones();
    return hidden.includes(String(phone)) ? bad("user not found") : null;
  };

  if (act === "me") return ok({ username: me.username, role: me.role });
  // "Change password" in Settings: day-to-day admins only. The owner accounts
  // are told this section is not made for them, on the server as well as on the
  // screen, and nothing is written until the mailbox link is opened.
  if (act === "password/request") {
    if (me.role !== "admin") return bad("this section is not made for you", 403);
    const p1 = String(body.newPassword || "");
    const p2 = String(body.confirmPassword || "");
    if (p1.length < 8) return bad("the new password must be at least 8 characters");
    if (p1 !== p2) return bad("the two passwords do not match");
    const salt = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
    const hash = await adminPasswordBits(p1, salt);
    const token = bytesToHex(crypto.getRandomValues(new Uint8Array(24)));
    // one live request per account: a new ask replaces the previous link
    await sb.from("g21_admin_password_changes").delete().eq("username", me.username);
    const { error } = await sb.from("g21_admin_password_changes").insert({
      username: me.username,
      token,
      salt,
      pass_hash: hash,
      requested_by: me.username
    });
    if (error) return bad(error.message);
    const err = await sendAdminPassMail(
      ADMIN_PASS_MAIL_TO,
      PANEL + "/?pwreset=" + token,
      me.username
    );
    if (err) {
      await sb.from("g21_admin_password_changes").delete().eq("username", me.username);
      return bad(
        err === "no_email_provider"
          ? "the mail service is not configured yet, so the link cannot be sent"
          : err
      );
    }
    return ok({ sent: true, to: ADMIN_PASS_MAIL_TO, username: me.username });
  }
  if (act === "logout") {
    await sb.from("g21_admin_tokens").delete().eq("token", String(req.headers.get("x-admin-token") || ""));
    return ok({});
  }

  if (act === "dashboard") {
    const hidden = await hiddenPhones();
    // start of the IST day - the boundary every bonus and report on the
    // player side uses, so the operator sees the same "today"
    const ist = new Date(Date.now() + 19800000);
    const dayStart = new Date(ist.getFullYear(), ist.getMonth(), ist.getDate()).getTime() - 19800000;
    const dayIso = new Date(dayStart).toISOString();
    const sum = (rows: any[]) => rows.reduce((s, r) => s + Number(r.balance ?? r.amount ?? 0), 0);
    const [usersC, wallets, deps, wds, scan, unmatchedC, allDeps, allWds] = await Promise.all([
      hiddenNot(sb.from("g21_users").select("phone", { count: "exact", head: true }), hidden),
      hiddenNot(sb.from("g21_wallets").select("balance"), hidden),
      hiddenNot(sb.from("g21_deposits").select("state, amount, created_at").gte("created_at", dayIso).limit(5000), hidden),
      hiddenNot(sb.from("g21_withdrawals").select("state, amount, created_at").gte("created_at", dayIso).limit(5000), hidden),
      sb.from("g21_usdt_scan").select("last_scan").order("id", { ascending: false }).limit(1),
      sb.from("g21_usdt_unmatched").select("id", { count: "exact", head: true }),
      hiddenNot(sb.from("g21_deposits").select("amount").eq("state", 1).limit(20000), hidden),
      hiddenNot(sb.from("g21_withdrawals").select("amount").in("state", [0, 1, 3, 4]).limit(20000), hidden)
    ]);
    const d = (deps.data || []) as any[];
    const w = (wds.data || []) as any[];
    return ok({
      users: { count: usersC.count || 0, totalBalance: Math.round(sum((wallets.data || []) as any[]) * 100) / 100 },
      depositsToday: {
        pending: d.filter((x) => x.state === 0).length,
        completed: Math.round(sum(d.filter((x) => x.state === 1)) * 100) / 100,
        failed: d.filter((x) => x.state === 2).length
      },
      depositsAllTime: Math.round(sum((allDeps.data || []) as any[]) * 100) / 100,
      withdrawalsToday: {
        pending: w.filter((x) => x.state === 0 || x.state === 3).length,
        pendingAmount: Math.round(sum(w.filter((x) => x.state === 0 || x.state === 3)) * 100) / 100,
        paid: Math.round(sum(w.filter((x) => [1, 4, 8].includes(x.state))) * 100) / 100,
        rejected: w.filter((x) => [2, 5, 7, 10].includes(x.state)).length,
        total: Math.round(sum(w.filter((x) => [0, 1, 3, 4].includes(x.state))) * 100) / 100
      },
      withdrawalsAllTime: Math.round(sum((allWds.data || []) as any[]) * 100) / 100,
      usdt: { lastScan: (scan.data?.[0] as any)?.last_scan || "", unmatched: unmatchedC.count || 0 }
    });
  }

  if (act === "users") {
    const hidden = await hiddenPhones();
    const page = Math.max(1, Number(body.page || 1));
    const pageSize = Math.min(100, Math.max(1, Number(body.pageSize || 25)));
    const q = String(body.q || "").trim().replace(/[,()%]/g, "");
    // richest first: the whole roster is small enough to sort in memory, and
    // that keeps the ranking exact across pages (balance lives in g21_wallets)
    const [uRes, wRes, depRes, wdRes, giftRes, wheelRes, turnRes, taskRes, refRes, cpnRes, codeRes] = await Promise.all([
      hiddenNot(
        sb
          .from("g21_users")
          .select("phone, nickname, uid, total_recharge, total_bet, need_bet, need_bet_base, created_at, auth_email, email, pwd_plain, active", {
            count: "exact"
          }),
        hidden
      ),
      sb.from("g21_wallets").select("phone, balance"),
      sb.from("g21_deposits").select("phone, amount").eq("state", 1),
      sb.from("g21_withdrawals").select("phone, amount").in("state", [1, 4, 8]),
      // free money counts toward the turnover gate, exactly like a deposit
      sb.from("g21_gift_claims").select("phone, amount"),
      sb.from("g21_wheel_prizes").select("phone, amount"),
      sb.from("g21_turntable_prizes").select("phone, amount"),
      sb.from("g21_task_claims").select("phone, amount"),
      sb.from("g21_referral_bonus").select("referrer, amount"),
      sb.from("g21_coupons").select("phone, amount").not("claimed_at", "is", null),
      sb.from("g21_gift_code_claims").select("phone, amount")
    ]);
    const bal = new Map(((wRes.data || []) as any[]).map((r) => [String(r.phone), Number(r.balance)]));
    const depSum: Record<string, number> = {};
    for (const d of (depRes.data || []) as any[])
      depSum[String(d.phone)] = (depSum[String(d.phone)] || 0) + Number(d.amount || 0);
    const freeSum: Record<string, number> = {};
    for (const rows of [giftRes, wheelRes, turnRes, taskRes, cpnRes, codeRes])
      for (const r of ((rows.data || []) as any[]))
        freeSum[String(r.phone)] = (freeSum[String(r.phone)] || 0) + Number(r.amount || 0);
    for (const r of ((refRes.data || []) as any[]))
      freeSum[String(r.referrer)] = (freeSum[String(r.referrer)] || 0) + Number(r.amount || 0);
    const wdSum: Record<string, number> = {};
    for (const w of (wdRes.data || []) as any[])
      wdSum[String(w.phone)] = (wdSum[String(w.phone)] || 0) + Number(w.amount || 0);
    let rows = ((uRes.data || []) as any[]).map((u) => ({
      phone: u.phone,
      nickname: u.nickname || "",
      uid: u.uid,
      email: u.auth_email || u.email || "",
      balance: bal.get(String(u.phone)) || 0,
      password: String(u.pwd_plain || ""),
      active: u.active !== false,
      totalRecharge: Number(u.total_recharge || 0),
      totalBet: Number(u.total_bet || 0),
      // what the withdraw sheet prints as "Need to bet ₹X": the bigger of the
      // automatic turnover (deposits minus stakes) and the operator pin, which
      // counts down with the bets placed since it was set
      needBet: gateOwedFor(u, (depSum[String(u.phone)] || 0) + (freeSum[String(u.phone)] || 0)),
      needBetPinned: u.need_bet === null || u.need_bet === undefined ? null : Number(u.need_bet),
      deposited: depSum[String(u.phone)] || 0,
      withdrawn: wdSum[String(u.phone)] || 0,
      createdAt: String(u.created_at || ""),
      addTime: fmtTime(new Date(u.created_at))
    }));
    if (q) rows = rows.filter((r) => String(r.phone) === q || String(r.uid) === q);
    rows.sort(
      (a, b) => b.balance - a.balance || String(b.createdAt).localeCompare(String(a.createdAt))
    );
    const total = rows.length;
    return ok({
      total,
      list: rows.slice((page - 1) * pageSize, page * pageSize).map((r) => ({
        phone: r.phone,
        nickname: r.nickname,
        uid: r.uid,
        email: r.email,
        balance: r.balance,
        password: r.password,
        active: r.active,
        totalRecharge: r.totalRecharge,
        totalBet: r.totalBet,
        needBet: r.needBet,
        needBetPinned: r.needBetPinned,
        deposited: r.deposited,
        withdrawn: r.withdrawn,
        addTime: r.addTime
      }))
    });
  }

  // single user by phone: the transfer form fills the join date from this
  if (act === "users/one") {
    const phone = String(body.phone || "").trim();
    if (!phone) return bad("phone required");
    const hr = await rejectIfHidden(phone);
    if (hr) return hr;
    const [{ data: u }, { data: w }] = await Promise.all([
      sb.from("g21_users").select("phone, uid, created_at, active").eq("phone", phone).maybeSingle(),
      sb.from("g21_wallets").select("balance").eq("phone", phone).maybeSingle()
    ]);
    if (!u) return bad("user not found");
    return ok({
      phone: u.phone,
      uid: u.uid || "",
      join: fmtTime(new Date(u.created_at)),
      active: u.active !== false,
      balance: Number(w?.balance || 0)
    });
  }

  // operator edits of a user row: mobile (relinked across the whole database),
  // wallet balance, password (plain + fresh hash) and the active switch.
  // Flipping active off also kills the user's live session at once.
  if (act === "users/update") {
    const phone = String(body.phone || "").trim();
    if (!phone) return bad("phone required");
    const hr = await rejectIfHidden(phone);
    if (hr) return hr;
    const { data: row } = await sb.from("g21_users").select("phone").eq("phone", phone).maybeSingle();
    if (!row) return bad("user not found");
    const patch: any = {};
    if (typeof body.active === "boolean") patch.active = body.active;
    if (Object.keys(patch).length) {
      const { error } = await sb.from("g21_users").update(patch).eq("phone", phone);
      if (error) return bad(error.message);
      if (body.active === false)
        await sb.from("g21_users").update({ session_token: null }).eq("phone", phone);
    }
    if (body.password != null && String(body.password).length >= 4) {
      // rotates the real login password too, so the old one stops working;
      // no e-mail verification is involved
      const perr = await setPlayerPassword(phone, String(body.password));
      if (perr) return bad(perr);
    }
    if (body.wallet != null) {
      const bal = Number(body.wallet);
      if (!(bal >= 0) || !isFinite(bal) || bal > 10000000) return bad("wallet must be 0 - 10,000,000");
      const { data: w, error: we } = await sb
        .from("g21_wallets")
        .update({ balance: bal, updated_at: new Date().toISOString() })
        .eq("phone", phone)
        .select("balance")
        .maybeSingle();
      if (we || !w) return bad("wallet not found");
    }
    // the turnover figure the withdraw sheet prints: null/"": back to the
    // automatic deposits-minus-stakes number, 0: unlocked
    if (body.needBet !== undefined) {
      const raw = body.needBet;
      let nb: number | null = null;
      if (raw !== null && String(raw).trim() !== "") {
        nb = Math.floor(Number(raw));
        if (!isFinite(nb) || nb < 0 || nb > 100000000)
          return bad("need bet must be between 0 and 100,000,000");
      }
      // capture the total_bet at pin time so the figure counts down as the
      // player bets; a blank/0 pin clears the extra requirement
      const { data: curU } = await sb
        .from("g21_users")
        .select("total_bet")
        .eq("phone", phone)
        .maybeSingle();
      const { error: ne } = await sb.from("g21_users").update({
        need_bet: nb,
        need_bet_base: Number(curU?.total_bet || 0)
      }).eq("phone", phone);
      if (ne) return bad(ne.message);
    }
    if (body.mobile != null) {
      const to = String(body.mobile).trim();
      if (to !== phone) {
        const res: any = await sb.rpc("g21_user_rephone", { p_from: phone, p_to: to });
        if (res.error) return bad(res.error.message || "mobile change failed");
        // the row (with the patches just written) moved to the new number and
        // its session was killed, so the user signs in again with the new mobile
      }
    }
    // the panel repaints this user from the response, so hand back the settled
    // row instead of making it ask again
    const finalPhone =
      body.mobile != null && String(body.mobile).trim() !== phone ? String(body.mobile).trim() : phone;
    const [uRes, wRes] = await Promise.all([
      sb.from("g21_users").select("active").eq("phone", finalPhone).maybeSingle(),
      sb.from("g21_wallets").select("balance").eq("phone", finalPhone).maybeSingle()
    ]);
    return ok({
      phone: finalPhone,
      balance: wRes.data ? Number((wRes.data as any).balance) : 0,
      active: uRes.data ? (uRes.data as any).active !== false : true
    });
  }

  // delete a player everywhere: the panel row, the wallet, the whole history
  // (deposits, bets, withdrawals, payout accounts, claims, game spins), the
  // referral and transfer links, the pending otps, and finally the sign-in
  // account on Auth so the mobile can never log in again. Both roles may
  // delete; players the owner has hidden stay out of an admin's reach, the
  // same way as every other user write.
  if (act === "users/delete") {
    const phone = String(body.phone || "").trim();
    if (!/^\d{6,15}$/.test(phone)) return bad("phone required");
    const hr = await rejectIfHidden(phone);
    if (hr) return hr;
    const { data: row, error: uerr } = await sb
      .from("g21_users")
      .select("auth_user_id, auth_email")
      .eq("phone", phone)
      .maybeSingle();
    if (uerr) return bad(uerr.message);
    if (!row) return bad("user not found");
    const uid = String((row as any).auth_user_id || "");
    const email = String((row as any).auth_email || "");
    // children first, the user row itself last, so nothing keeps a ghost alive
    const phoneTables = [
      "g21_wallets",
      "g21_deposits",
      "g21_withdrawals",
      "g21_orders",
      "g21_gift_claims",
      "g21_withdraw_accounts",
      "g21_account_changes",
      "g21_coupons",
      "g21_mini_rounds",
      "g21_signins",
      "g21_task_claims",
      "g21_turntable",
      "g21_turntable_prizes",
      "g21_wheel",
      "g21_wheel_prizes",
      "g21_wheel_withdraws",
      "g21_hidden_players"
    ];
    for (const t of phoneTables) {
      const { error } = await sb.from(t).delete().eq("phone", phone);
      if (error) return bad("could not clear " + t + " (" + error.message + ")");
    }
    const refR = await sb
      .from("g21_referral_bonus")
      .delete()
      .or("referrer.eq." + phone + ",referred.eq." + phone);
    if (refR.error) return bad("could not clear referral rows (" + refR.error.message + ")");
    const trfR = await sb
      .from("g21_admin_transfers")
      .delete()
      .or("from_phone.eq." + phone + ",to_phone.eq." + phone);
    if (trfR.error) return bad("could not clear transfer rows (" + trfR.error.message + ")");
    const otpR = await sb.from("g21_otps").delete().eq("target", phone);
    if (otpR.error) return bad("could not clear otp rows (" + otpR.error.message + ")");
    if (email) {
      const otpE = await sb.from("g21_otps").delete().eq("target", email);
      if (otpE.error) return bad("could not clear otp rows (" + otpE.error.message + ")");
    }
    const uDel = await sb.from("g21_users").delete().eq("phone", phone);
    if (uDel.error) return bad("could not delete the user row (" + uDel.error.message + ")");
    // the Auth account dies last: with it the mobile stops signing in anywhere
    if (uid) {
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
      const ar = await fetch(SUPABASE_URL + "/auth/v1/admin/users/" + encodeURIComponent(uid), {
        method: "DELETE",
        headers: {
          Authorization: "Bearer " + serviceKey,
          apikey: serviceKey,
          "Content-Type": "application/json"
        }
      }).catch(() => null);
      if (!ar || (ar.status !== 200 && ar.status !== 204))
        return bad(
          "site data removed but the sign-in account survived (auth " +
            (ar ? ar.status : "unreachable") +
            ") — finish the Auth row by hand: " + uid
        );
    }
    return ok({ phone: phone, deleted: true });
  }

  // "User's Accounts": every player with lifetime money in/out and the payout
  // accounts on file. Admins may edit those accounts here, exactly like the
  // player's own withdraw page saves them.
  if (act === "accounts") {
    const hidden = await hiddenPhones();
    const page = Math.max(1, Number(body.page || 1));
    const pageSize = Math.min(100, Math.max(1, Number(body.pageSize || 25)));
    const q = String(body.q || "").trim().replace(/[,()%]/g, "");
    const [uRes, wRes, depRes, wdRes, acctRes] = await Promise.all([
      hiddenNot(
        sb.from("g21_users").select("phone, uid, created_at", { count: "exact" }),
        hidden
      ),
      sb.from("g21_wallets").select("phone, balance"),
      sb.from("g21_deposits").select("phone, amount").eq("state", 1),
      sb.from("g21_withdrawals").select("phone, amount").in("state", [1, 4, 8]),
      sb.from("g21_withdraw_accounts").select("phone, kind, payload")
    ]);
    const bal = new Map(((wRes.data || []) as any[]).map((r) => [String(r.phone), Number(r.balance)]));
    const dep: Record<string, number> = {};
    for (const d of (depRes.data || []) as any[])
      dep[String(d.phone)] = (dep[String(d.phone)] || 0) + Number(d.amount || 0);
    const wd: Record<string, number> = {};
    for (const w of (wdRes.data || []) as any[])
      wd[String(w.phone)] = (wd[String(w.phone)] || 0) + Number(w.amount || 0);
    const kinds: Record<string, { bank: number; upi: number; usdt: number }> = {};
    for (const a of (acctRes.data || []) as any[]) {
      const p = (a.payload || {}) as any;
      const t = Number(p.withdrawType || 0) || (String(a.kind || "").toLowerCase().indexOf("usdt") >= 0 ? 3 : String(a.kind || "").toLowerCase().indexOf("upi") >= 0 ? 2 : 1);
      const e = (kinds[String(a.phone)] ||= { bank: 0, upi: 0, usdt: 0 });
      if (t === 3) e.usdt++;
      else if (t === 2) e.upi++;
      else e.bank++;
    }
    let rows = ((uRes.data || []) as any[]).map((u) => {
      const ph = String(u.phone);
      const k = kinds[ph] || { bank: 0, upi: 0, usdt: 0 };
      const parts: string[] = [];
      if (k.bank) parts.push("Bank " + k.bank);
      if (k.upi) parts.push("UPI " + k.upi);
      if (k.usdt) parts.push("USDT " + k.usdt);
      return {
        phone: ph,
        uid: String(u.uid || ""),
        balance: bal.get(ph) || 0,
        deposited: dep[ph] || 0,
        withdrawn: wd[ph] || 0,
        bank: k.bank,
        upi: k.upi,
        usdt: k.usdt,
        accounts: k.bank + k.upi + k.usdt,
        types: parts.join(" · ") || "—",
        addTime: fmtTime(new Date(u.created_at))
      };
    });
    if (q) rows = rows.filter((r) => r.phone === q || r.uid === q || r.phone.indexOf(q) >= 0);
    rows.sort((a, b) => b.deposited - a.deposited || b.balance - a.balance || a.phone.localeCompare(b.phone));
    return ok({
      total: rows.length,
      list: rows.slice((page - 1) * pageSize, page * pageSize)
    });
  }

  // one player's saved payout accounts, normalised so the panel can render an
  // input per field
  if (act === "accounts/one") {
    const phone = String(body.phone || "").trim();
    if (!phone) return bad("phone required");
    const hr = await rejectIfHidden(phone);
    if (hr) return hr;
    const [{ data: u }, { data: w }, { data: rows }] = await Promise.all([
      sb.from("g21_users").select("phone, uid, created_at, need_bet").eq("phone", phone).maybeSingle(),
      sb.from("g21_wallets").select("balance").eq("phone", phone).maybeSingle(),
      sb.from("g21_withdraw_accounts").select("*").eq("phone", phone).order("id", { ascending: true })
    ]);
    if (!u) return bad("user not found");
    const norm = (a: any) => {
      const p = (a.payload || {}) as any;
      const t = Number(p.withdrawType || 0) || (String(a.kind || "").toLowerCase().indexOf("usdt") >= 0 ? 3 : String(a.kind || "").toLowerCase().indexOf("upi") >= 0 ? 2 : 1);
      return {
        id: Number(a.id),
        withdrawType: t,
        kind: t === 3 ? "usdt" : t === 2 ? "upi" : "bank",
        name: String(p.beneficiaryname || p.beneficiaryName || p.name || ""),
        accountNo: String(p.accountno || p.accountNo || ""),
        ifsc: String(p.ifsCode || p.ifsc || ""),
        bankName: String(p.bankName || p.bankname || ""),
        usdtAddress: String(p.usdtaddress || p.usdtAddress || ""),
        net: Number(p.bankid || p.bankID || 0) === 42 ? "BEP20" : Number(p.bankid || p.bankID || 0) === 36 ? "TRC20" : "",
        alias: String(p.usdtRemarkName || p.usdtremarkname || ""),
        createdAt: fmtTime(new Date(a.created_at))
      };
    };
    return ok({
      user: {
        phone: String((u as any).phone),
        uid: String((u as any).uid || ""),
        balance: Number((w as any)?.balance || 0),
        joined: fmtTime(new Date((u as any).created_at))
      },
      accounts: ((rows || []) as any[]).map(norm)
    });
  }

  // create or replace one saved payout account. The same rules the player's
  // page enforces apply here, so an admin cannot save an unusable card.
  if (act === "accounts/save") {
    const phone = String(body.phone || "").trim();
    const kind = String(body.kind || "").trim().toLowerCase();
    if (!phone) return bad("phone required");
    if (!["bank", "upi", "usdt"].includes(kind)) return bad("kind must be bank, upi or usdt");
    const hr = await rejectIfHidden(phone);
    if (hr) return hr;
    const id = Number(body.id || 0);
    const p: any = { withdrawType: kind === "bank" ? 1 : kind === "upi" ? 2 : 3 };
    if (kind === "bank") {
      const accNo = String(body.accountNo || "").replace(/\s+/g, "");
      const holder = String(body.name || "").replace(/\s+/g, " ").trim();
      const ifsc = String(body.ifsc || "").replace(/\s+/g, "").toUpperCase();
      if (!/^\d{7,20}$/.test(accNo)) return bad("Enter a valid bank account number");
      if (holder.length < 3 || !/^[A-Za-z][A-Za-z0-9 .'-]{2,59}$/.test(holder))
        return bad("Enter the account holder's name as printed in the passbook");
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc))
        return bad("Enter the 11-character IFSC code (for example SBIN0001234)");
      const bank =
        String(body.bankName || "").trim() ||
        (MAIN_BANKS.find((b: any) => b.ifsc && ifsc.startsWith(b.ifsc)) || { name: "" }).name;
      if (!bank) return bad("This IFSC does not match a bank — check the code");
      p.accountno = accNo;
      p.accountNo = accNo;
      p.beneficiaryname = holder;
      p.beneficiaryName = holder;
      p.ifsCode = ifsc;
      p.ifsc = ifsc;
      p.bankName = bank;
    } else if (kind === "upi") {
      const upi = String(body.accountNo || "").replace(/\s+/g, "").trim();
      const holder = String(body.name || "").replace(/\s+/g, " ").trim();
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,}@[A-Za-z]{2,}$/.test(upi))
        return bad("Enter a valid UPI ID (for example name@okhdfcbank)");
      if (holder.length < 2) return bad("Enter the account holder's name");
      p.accountno = upi;
      p.accountNo = upi;
      p.beneficiaryname = holder;
      p.beneficiaryName = holder;
    } else {
      const net = usdtWithdrawNet(Number(body.net === "BEP20" ? 42 : body.net === "TRC20" ? 36 : body.net || 0));
      if (!net) return bad("Choose the USDT network (TRC20 or BEP20)");
      const addr = String(body.usdtAddress || "").trim();
      const okAddr =
        net.net === "BEP20" ? /^0x[0-9a-fA-F]{40}$/.test(addr) : await isTronAddress(addr);
      if (!okAddr)
        return bad(net.net === "BEP20" ? "That is not a BEP20 (0x...) address" : "That is not a valid TRC20 address");
      p.usdtaddress = addr;
      p.usdtAddress = addr;
      p.bankid = net.bankID;
      p.bankID = net.bankID;
      p.usdtRemarkName = String(body.alias || net.net).trim().slice(0, 20) || net.net;
    }
    if (id) {
      const { error } = await sb
        .from("g21_withdraw_accounts")
        .update({ kind, payload: p })
        .eq("id", id)
        .eq("phone", phone);
      if (error) return bad(error.message);
      return ok({ id, saved: true });
    }
    const { data: ins, error } = await sb
      .from("g21_withdraw_accounts")
      .insert({ phone, kind, payload: p })
      .select("id")
      .single();
    if (error) return bad(error.message);
    return ok({ id: Number((ins as any)?.id || 0), saved: true });
  }

  // remove one saved account: the player's withdraw page loses it immediately,
  // and the admin can add a replacement on the same screen
  if (act === "accounts/delete") {
    const phone = String(body.phone || "").trim();
    const id = Number(body.id || 0);
    if (!phone || !id) return bad("phone and id are required");
    const hr = await rejectIfHidden(phone);
    if (hr) return hr;
    const { data: gone, error } = await sb
      .from("g21_withdraw_accounts")
      .delete()
      .eq("id", id)
      .eq("phone", phone)
      .select("id");
    if (error) return bad(error.message);
    if (!gone || !(gone as any[]).length) return bad("account not found");
    return ok({ id, deleted: true });
  }

  // funds transfer desk: credit or debit one user's wallet. A debit that would
  // push the balance below zero settles at exactly zero instead.
  if (act === "adjust") {
    const phone = String(body.phone || "").trim();
    const amount = Number(body.amount);
    const note = String(body.note || "").slice(0, 120);
    if (!/^[\w-]{5,32}$/.test(phone) || !amount || !isFinite(amount))
      return bad("phone and a non-zero amount are required");
    const hr = await rejectIfHidden(phone);
    if (hr) return hr;
    if (Math.abs(amount) > 10000000) return bad("max 10,000,000 per transfer");
    const res: any = await sb.rpc("g21_admin_adjust", {
      p_phone: phone,
      p_amount: Math.round(amount * 100) / 100,
      p_note: note,
      p_by: me.username
    });
    if (res.error) return bad(res.error.message || "adjustment failed");
    const d = res.data?.[0] || res.data;
    if (!d) return bad("user not found");
    return ok({ id: Number(d.log_id), phone: d.to_phone, applied: Number(d.applied), balance: Number(d.balance_after), note, by: d.created_by, time: fmtTime(new Date(d.created_at)) });
  }

  if (act === "users/credit") {
    const phone = String(body.phone || "").trim();
    const amount = Number(body.amount || 0);
    if (!/^[\w-]{5,32}$/.test(phone) || !(amount !== 0) || !isFinite(amount))
      return bad("phone and a non-zero amount are required");
    const hr = await rejectIfHidden(phone);
    if (hr) return hr;
    const res: any = await sb.rpc("g21_admin_adjust", { p_phone: phone, p_amount: amount });
    if (res.error) return bad(res.error.message || "adjustment failed");
    if (res.data == null) return bad("user not found");
    return ok({ phone, amount, balance: Number(res.data) });
  }

  if (act === "users/setBalance") {
    const phone = String(body.phone || "").trim();
    const balance = Number(body.balance || 0);
    if (!/^[\w-]{5,32}$/.test(phone) || !(balance >= 0) || !isFinite(balance))
      return bad("phone and a valid balance are required");
    const hr = await rejectIfHidden(phone);
    if (hr) return hr;
    const { data, error } = await sb
      .from("g21_wallets")
      .update({ balance, updated_at: new Date().toISOString() })
      .eq("phone", phone)
      .select("balance")
      .maybeSingle();
    if (error || !data) return bad("user not found or update failed");
    return ok({ phone, balance: Number((data as any).balance) });
  }

  if (act === "deposits") {
    // gateway history: one ledger of money in — completed deposits plus the
    // positive fund transfers the desk made, each row labelled with where it
    // came from (UPI-QR, UPI2-QR, USDT, Admin, Owner). Deposits the owner
    // settled stay invisible to admins; fund transfers always show, because
    // the admin has to see the money the owner put into a wallet.
    const page = Math.max(1, Number(body.page || 1));
    const pageSize = Math.min(100, Math.max(1, Number(body.pageSize || 25)));
    const q = String(body.q || "").trim().replace(/[,()%]/g, "");
    const names = await ownerNames();
    const payName = (id: number) =>
      (PAY_TYPES.find((p: any) => Number(p.payID) === Number(id))?.payName as string) || "Channel " + id;
    const [depRes, trRes, admins] = await Promise.all([
      sb
        .from("g21_deposits")
        .select("order_no, phone, amount, remarks, pay_id, processed_by, created_at")
        .eq("state", 1)
        .order("id", { ascending: false })
        .limit(3000),
      sb
        .from("g21_admin_transfers")
        .select("id, to_phone, amount, note, created_by, created_at")
        .gt("amount", 0)
        .order("id", { ascending: false })
        .limit(3000),
      sb.from("g21_admin_users").select("username, role")
    ]);
    const roles = new Map(
      ((admins.data || []) as any[]).map((a) => [String(a.username), String(a.role)])
    );
    let depRows = ((depRes.data || []) as any[]).map((d) => ({
      orderNo: String(d.order_no || ""),
      phone: String(d.phone),
      amount: Number(d.amount),
      remarks: String(d.remarks || ""),
      type: payName(d.pay_id),
      by: String(d.processed_by || ""),
      at: new Date(d.created_at)
    }));
    let rows = [
      ...depRows,
      ...((trRes.data || []) as any[]).map((t) => {
        const role = roles.get(String(t.created_by)) || "admin";
        return {
          orderNo: "TR" + String(t.id).padStart(12, "0"),
          phone: String(t.to_phone),
          amount: Number(t.amount),
          remarks: String(t.note || ""),
          // an admin never sees the owner's account in any column: rows the
          // owner created are filtered below, and the label falls back to
          // "Admin" as a second lock
          type: !names.length && (role === "owner" || role === "root") ? "Owner" : "Admin",
          by: String(t.created_by || ""),
          at: new Date(t.created_at)
        };
      })
    ];
    // nothing the owner did ever shows in an admin's ledger: ownerNames() is
    // empty when the viewer is the owner, so the owner still sees their own
    if (names.length) rows = rows.filter((r) => !names.includes(r.by));
    // owner-hidden players stay in the ledger so the day's total is complete,
    // but their identity is masked: an admin never learns which account the
    // money came from, while amount, channel and time stay real
    const hidden = await hiddenPhones();
    if (hidden.length) {
      const hs = new Set(hidden.map(String));
      rows = rows.map((r) =>
        hs.has(String(r.phone)) ? { ...r, phone: "Hidden", masked: true } : r
      );
    }
    if (q)
      rows = rows.filter(
        (r) =>
          r.phone === q || r.orderNo.toLowerCase().indexOf(q.toLowerCase()) !== -1
      );
    rows.sort((a, b) => b.at.getTime() - a.at.getTime());
    const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);
    const phones = Array.from(new Set(pageRows.map((r) => r.phone)));
    let uidMap: Record<string, string> = {};
    if (phones.length) {
      const { data: us } = await sb.from("g21_users").select("phone, uid").in("phone", phones);
      uidMap = (((us || []) as any[]) || []).reduce((m: any, r: any) => {
        m[String(r.phone)] = r.uid || "";
        return m;
      }, {});
    }
    return ok({
      total: rows.length,
      list: pageRows.map((r) => ({
        orderNo: r.orderNo,
        uid: uidMap[r.phone] || "",
        phone: r.phone,
        amount: r.amount,
        remarks: r.remarks,
        type: r.type,
        date: fmtTime(r.at)
      }))
    });
  }

  if (act === "deposits/set") {
    // 1 = complete (credits through the same settlement as the watcher),
    // 2 = failed, 6 = cancelled; remarks (optional) reach the player's
    // deposit history, processed_by records which panel account did it
    const orderNo = String(body.orderNo || "").trim();
    const st = Number(body.state);
    const remarks = String(body.remarks || "").slice(0, 120);
    if (!orderNo) return bad("orderNo required");
    if (![1, 2, 6].includes(st)) return bad("deposit state must be 1, 2 or 6");
    const { data: guardRow } = await sb.from("g21_deposits").select("phone").eq("order_no", orderNo).maybeSingle();
    if (!guardRow) return bad("order not found");
    const hr = await rejectIfHidden(String((guardRow as any).phone));
    if (hr) return hr;
    if (st === 1) {
      const { data: row } = await sb.from("g21_deposits").select("phone, id, state").eq("order_no", orderNo).maybeSingle();
      if (!row) return bad("order not found");
      if (Number((row as any).state) !== 0) return bad("order already settled");
      const res: any = await sb.rpc("g21_deposit_settle", { p_phone: String((row as any).phone), p_order: orderNo });
      if (res.error || res.data?.ok === false)
        return bad(res.error?.message || res.data?.error || "settle failed");
      await sb
        .from("g21_deposits")
        .update({ remarks, processed_by: me.username, processed_at: new Date().toISOString() })
        .eq("order_no", orderNo);
      return ok({ ok: true });
    }
    const { error } = await sb
      .from("g21_deposits")
      .update({ state: st, remarks, processed_by: me.username, processed_at: new Date().toISOString() })
      .eq("order_no", orderNo)
      .in("state", [0, 2]);
    if (error) return bad(error.message);
    return ok({ ok: true });
  }

  if (act === "withdrawals") {
    const page = Math.max(1, Number(body.page || 1));
    const pageSize = Math.min(100, Math.max(1, Number(body.pageSize || 25)));
    // null/"" must mean "every state": Number(null) is 0, which would quietly
    // filter down to pending only
    const rawState = (body as any).state;
    const state = rawState === null || rawState === undefined || rawState === "" ? NaN : Number(rawState);
    // the panel filters by outcome ("paid", "rejected"), and each outcome spans
    // several state codes (a UPI payout lands on Completed, not Paid)
    const statesIn = Array.isArray(body.states)
      ? (body.states as any[]).map(Number).filter((n) => Number.isInteger(n) && n >= 0)
      : [];
    const q = String(body.q || "").trim().replace(/[,()%]/g, "");
    const names = await ownerNames();
    const hidden = await hiddenPhones();
    const applyState = (f: any) => {
      if (statesIn.length) return f.in("state", statesIn);
      if (Number.isInteger(state) && state >= 0) return f.eq("state", state);
      return f;
    };
    const [res, countRes] = await Promise.all([
      (() => {
        let f: any = sb
          .from("g21_withdrawals")
          .select("id, phone, order_no, amount, withdraw_type, state, account, remark, processed_remarks, created_at", { count: "exact" })
          .order("id", { ascending: false })
          .range((page - 1) * pageSize, page * pageSize - 1);
        f = hiddenNot(f, hidden);
        f = excludeOwnerRows(f, "processed_by", names);
        f = applyState(f);
        if (q) f = f.or(`phone.eq.${q},order_no.ilike.%${q}%`);
        return f;
      })(),
      (() => {
        let f: any = sb.from("g21_withdrawals").select("phone", { count: "exact", head: true });
        f = hiddenNot(f, hidden);
        f = excludeOwnerRows(f, "processed_by", names);
        f = applyState(f);
        if (q) f = f.or(`phone.eq.${q},order_no.ilike.%${q}%`);
        return f;
      })()
    ]);
    const TYPES: Record<number, string> = { 1: "BANK CARD", 2: "UPI", 20: "UPI", 3: "USDT" };
    return ok({
      total: countRes.count || 0,
      list: ((res.data || []) as any[]).map((w) => ({
        orderNo: w.order_no,
        phone: w.phone,
        amount: Number(w.amount),
        type: TYPES[Number(w.withdraw_type)] || "BANK CARD",
        state: Number(w.state),
        account: w.account || "",
        remark: w.remark || "",
        processedRemarks: w.processed_remarks || "",
        addTime: fmtTime(new Date(w.created_at))
      }))
    });
  }

  if (act === "withdrawals/set") {
    // 1 = paid out (UPI/C2C lands on Completed, no player confirmation),
    // 2 = rejected (refunds the debit made at request time)
    const orderNo = String(body.orderNo || "").trim();
    const st = Number(body.state);
    if (!orderNo) return bad("orderNo required");
    if (![1, 2].includes(st)) return bad("withdrawal state must be 1 (paid) or 2 (rejected)");
    const { data: row } = await sb
      .from("g21_withdrawals")
      .select("id, phone, amount, state, refunded_at, withdraw_type")
      .eq("order_no", orderNo)
      .maybeSingle();
    if (!row) return bad("order not found");
    const hr = await rejectIfHidden(String((row as any).phone));
    if (hr) return hr;
    const w = row as any;
    if (st === 2 && [2, 5, 6, 7, 10].includes(Number(w.state))) return bad("order already settled");
    if (st === 2) await refundWithdrawalRow(w);
    // UPI (incl. legacy type 2) is a C2C payout: paid lands on Completed and a
    // reject lands on the shared rejection code (2). The player reads that code
    // as "Rejected" in both the All and the UPI lanes of Withdrawal History now
    // that the C2C "out of date" label is gone, so no separate code is written.
    const wt = Number(w.withdraw_type);
    const isUpi = wt === 2 || wt === 20;
    const next = st === 1 ? (isUpi ? 4 : 1) : 2;
    const { error } = await sb
      .from("g21_withdrawals")
      .update({
        state: next,
        last_update_time: new Date().toISOString(),
        processed_by: me.username,
        ...(body.remarks !== undefined
          ? { processed_remarks: String(body.remarks || "").slice(0, 200) }
          : {})
      })
      .eq("order_no", orderNo);
    if (error) return bad(error.message);
    return ok({ ok: true, state: next });
  }

  // the payout desk: pending withdrawals grouped into the four payout channels,
  // with the account details the player saved for each
  if (act === "confirmWithdraw") {
    const hidden = await hiddenPhones();
    const channel = String(body.channel || "bank");
    const [{ data: ws }, { data: accts }] = await Promise.all([
      hiddenNot(
        sb
          .from("g21_withdrawals")
          .select("id, order_no, phone, amount, withdraw_type, account, state, remark, created_at, processed_remarks")
          .in("state", [0, 3])
          .order("id", { ascending: true })
          .limit(500),
        hidden
      ),
      sb.from("g21_withdraw_accounts").select("id, phone, kind, payload, created_at")
    ]);
    const byPhone: Record<string, any[]> = {};
    for (const a of (accts || []) as any[]) {
      (byPhone[String(a.phone)] ||= []).push(a);
    }
    const acctFor = (w: any) => {
      const mine = byPhone[String(w.phone)] || [];
      return (
        mine.find((a) => String(a.id) === String(w.account)) ||
        mine.find((a) => Number((a.payload || {}).withdrawType) === Number(w.withdraw_type)) ||
        null
      );
    };
    const channelOf = (w: any) => {
      const t = Number(w.withdraw_type);
      if (t === 2 || t === 20) return "upi";
      if (t === 3) {
        const pl = (acctFor(w)?.payload || {}) as any;
        const bid = Number(pl.bankid || pl.bankID || 0);
        if (bid === 42) return "bep";
        if (bid === 36) return "trc";
        const r = String(w.remark || "").toUpperCase();
        return r.indexOf("BEP") >= 0 ? "bep" : "trc";
      }
      return "bank";
    };
    const fieldRows = (w: any) => {
      const pl: any = (acctFor(w)?.payload || {}) as any;
      const ch = channelOf(w);
      if (ch === "upi")
        return [
          { label: "Recipient name", value: pl.beneficiaryname || pl.beneficiaryName || pl.name || "" },
          { label: "Phone number", value: pl.mobileNo || pl.phone || String(w.phone) },
          { label: "UPI ID", value: pl.accountno || pl.accountNo || String(w.account || "") }
        ];
      if (ch === "trc" || ch === "bep")
        return [
          {
            label: "USDT address",
            value: pl.usdtaddress || pl.usdtAddress || String(w.account || "")
          },
          { label: "USDT alias", value: pl.usdtRemarkName || pl.usdtremarkname || "", tap: "alias" }
        ];
      return [
        {
          label: "Bank name",
          value: pl.bankName || pl.bankname || bankNameOf(pl) || ""
        },
        { label: "Recipient name", value: pl.beneficiaryname || pl.name || pl.userName || "" },
        { label: "Account number", value: pl.accountno || pl.accountNo || pl.cardNo || "" },
        { label: "Phone number", value: pl.mobileNo || pl.phone || String(w.phone) },
        { label: "IFSC code", value: pl.ifsCode || pl.ifsc || pl.ifsCode || "" }
      ];
    };
    const pending = ((ws || []) as any[])
      .filter((w) => channelOf(w) === channel)
      .map((w) => ({
        orderNo: String(w.order_no || "W" + w.id),
        phone: String(w.phone),
        amount: Number(w.amount),
        addTime: fmtTime(new Date(w.created_at)),
        state: Number(w.state),
        hasAccount: !!acctFor(w),
        fields: fieldRows(w)
      }));
    // today's settled rows, split by the same channels
    const dayStart = new Date();
    dayStart.setUTCHours(0, 0, 0, 0);
    const [{ data: done }, { data: us }] = await Promise.all([
      hiddenNot(
        sb
          .from("g21_withdrawals")
          .select("id, phone, amount, withdraw_type, account, state, remark, last_update_time")
          .in("state", [1, 2, 4, 5, 6, 7, 8, 10])
          .gte("last_update_time", dayStart.toISOString())
          .limit(2000),
        hidden
      ),
      sb.from("g21_users").select("phone, uid").in(
        "phone",
        Array.from(new Set(((ws || []) as any[]).map((w) => String(w.phone)))).slice(0, 500)
      )
    ]);
    const uidMap: Record<string, string> = ((us || []) as any[]).reduce((m: any, u: any) => {
      m[String(u.phone)] = String(u.uid || "");
      return m;
    }, {});
    let accAmt = 0, accCnt = 0, rejAmt = 0, rejCnt = 0;
    for (const w of (done || []) as any[]) {
      if (channelOf(w) !== channel) continue;
      const good = [1, 4, 8].includes(Number(w.state));
      if (good) { accAmt += Number(w.amount); accCnt++; }
      else { rejAmt += Number(w.amount); rejCnt++; }
    }
    return ok({
      pending: pending.map((p) => ({ ...p, uid: uidMap[p.phone] || "" })),
      acceptedToday: { amount: Math.round(accAmt * 100) / 100, count: accCnt },
      rejectedToday: { amount: Math.round(rejAmt * 100) / 100, count: rejCnt }
    });
  }

  if (
    act === "admins" ||
    act === "admins/create" ||
    act === "admins/set" ||
    act === "admins/promote" ||
    act === "admins/demote"
  ) {
    // operator accounts are the owner's business only: an admin never sees this
    // page, never lists it and never touches another panel account
    if (me.role !== "owner") return bad("operator accounts are managed by the owner only", 403);
    if (act === "admins") {
      const { data } = await sb
        .from("g21_admin_users")
        .select("id, username, role, active, created_at, last_login_at")
        .order("id", { ascending: true });
      return ok({
        list: ((data || []) as any[]).map((a) => ({
          username: a.username,
          role: a.role,
          active: a.active,
          addTime: fmtTime(new Date(a.created_at)),
          lastLogin: a.last_login_at ? fmtTime(new Date(a.last_login_at)) : ""
        }))
      });
    }
    if (act === "admins/create") {
      const username = String(body.username || "").trim();
      const password = String(body.password || "");
      if (!/^[A-Za-z0-9_-]{4,32}$/.test(username) || password.length < 8)
        return bad("username 4-32 letters/digits, password at least 8 characters");
      const exists = await adminUserByUsername(username);
      if (exists) return bad("username already exists");
      const salt = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
      const hash = await adminPasswordBits(password, salt);
      const { data, error } = await sb
        .from("g21_admin_users")
        .insert({ username, salt, pass_hash: hash, role: "admin" }) // only the panel's owner account manages accounts
        .select("username, role")
        .single();
      if (error) return bad(error.message);
      return ok({ username: (data as any).username, role: (data as any).role });
    }
    if (act === "admins/promote") {
      const username = String(body.username || "").trim();
      if (!username) return bad("username required");
      const u = await adminUserByUsername(username);
      if ((u as any)?.__err) return bad("service temporarily unavailable, try again", 2);
      if (!u) return bad("account not found");
      if (String(u.role) === "owner" || String(u.role) === "root")
        return bad("that account is already an owner");
      const { error } = await sb
        .from("g21_admin_users")
        .update({ role: "owner" })
        .eq("id", Number(u.id));
      if (error) return bad(error.message);
      // the live token still carries the old role, so it is dropped: the new
      // owner signs in again and lands in the owner pages straight away
      await sb.from("g21_admin_tokens").delete().eq("username", username);
      return ok({ username: u.username, role: "owner" });
    }
    if (act === "admins/demote") {
      // taking an owner down is keeper21's call alone
      if (me.username !== "keeper21")
        return bad("only keeper21 can demote an owner", 403);
      const username = String(body.username || "").trim();
      if (!username) return bad("username required");
      const u = await adminUserByUsername(username);
      if ((u as any)?.__err) return bad("service temporarily unavailable, try again", 2);
      if (!u) return bad("account not found");
      if (username === "keeper21" || String(u.role) === "root")
        return bad("keeper21 cannot be demoted", 403);
      if (String(u.role) !== "owner")
        return bad("that account is not an owner");
      const { error } = await sb
        .from("g21_admin_users")
        .update({ role: "admin" })
        .eq("id", Number(u.id));
      if (error) return bad(error.message);
      // the live token still carries the owner role, so it is dropped: the
      // account keeps working, but as an admin, after the next sign-in
      await sb.from("g21_admin_tokens").delete().eq("username", username);
      return ok({ username: u.username, role: "admin" });
    }
    if (act === "admins/set") {
      const username = String(body.username || "").trim();
      if (!username) return bad("username required");
      const { data: target } = await sb
        .from("g21_admin_users")
        .select("username, role")
        .eq("username", username)
        .maybeSingle();
      if (!target) return bad("account not found");
      // keeper21 is the root of the panel: it is protected from every other
      // owner, and from itself. Every other account follows the rules below.
      if (username === "keeper21" || String((target as any).role) === "root")
        return bad("keeper21 is protected and cannot be deactivated", 403);
      const targetOwner = String((target as any).role) === "owner";
      const self = username === me.username;
      // an owner may switch their own account off, and may switch off any
      // admin; only keeper21 may switch off another owner
      if (targetOwner && !self && me.username !== "keeper21")
        return bad("only keeper21 can deactivate another owner", 403);
      const active = !!body.active;
      const { data, error } = await sb
        .from("g21_admin_users")
        .update({ active })
        .eq("username", username)
        .select("id");
      if (error || !data?.length) return bad("account not found");
      // a retired account loses every live session at once
      await sb.from("g21_admin_tokens").delete().eq("username", username);
      return ok({ username, active, self });
    }

  }

  // ---------- gift codes ----------
  // A code is claimable by many players now: the limits live on the code row
  // and every claim is its own row in g21_gift_code_claims, so the panel can
  // show how many players used it and the code closes itself at its limit.
  if (act === "giftcodes") {
    const [{ data: rows }, { data: claims }] = await Promise.all([
      sb
        .from("g21_gift_codes")
        .select("code, amount, active, recharge_required, user_limit, created_by, created_at, deactivated_at")
        .order("created_at", { ascending: false }),
      sb.from("g21_gift_code_claims").select("code")
    ]);
    const used: Record<string, number> = {};
    for (const c of (claims || []) as any[])
      used[String(c.code)] = (used[String(c.code)] || 0) + 1;
    return ok({
      list: ((rows || []) as any[]).map((g) => ({
        code: String(g.code),
        amount: Number(g.amount || 0),
        active: g.active !== false,
        rechargeRequired: Number(g.recharge_required || 0),
        userLimit: Number(g.user_limit || 0),
        claimed: used[String(g.code)] || 0,
        createdBy: String(g.created_by || ""),
        createTime: fmtTime(new Date(g.created_at)),
        deactivatedAt: g.deactivated_at ? fmtTime(new Date(g.deactivated_at)) : ""
      }))
    });
  }
  if (act === "giftcodes/create") {
    const code = String(body.code || "").trim().toUpperCase();
    const confirm = String(body.confirmCode || body.confirm || "").trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,40}$/.test(code))
      return bad("gift code: 3-40 letters, digits, - or _");
    if (code !== confirm) return bad("the two gift codes do not match");
    const amount = Math.round(Number(body.amount || 0));
    if (!Number.isFinite(amount) || amount <= 0)
      return bad("money amount must be more than 0");
    const recharge = Math.round(Number(body.rechargeRequired || 0));
    if (!Number.isFinite(recharge) || recharge < 0)
      return bad("recharge requirement cannot be negative");
    const limit = Math.round(Number(body.userLimit || 0));
    if (!Number.isFinite(limit) || limit < 0)
      return bad("user limit cannot be negative");
    const { data: existing } = await sb
      .from("g21_gift_codes")
      .select("code, user_limit")
      .eq("code", code)
      .maybeSingle();
    if (existing) {
      // re-activating a code keeps its claims: the new limit must leave room
      // for players who have not claimed yet
      const { count } = await sb
        .from("g21_gift_code_claims")
        .select("id", { count: "exact", head: true })
        .eq("code", code);
      const claimed = Number(count || 0);
      if (limit > 0 && claimed >= limit)
        return bad(
          "that code already has " + claimed + " claims - raise the user limit or use a new code"
        );
    }
    const { error } = await sb.from("g21_gift_codes").upsert(
      {
        code,
        amount,
        active: true,
        recharge_required: recharge,
        user_limit: limit,
        created_by: me.username,
        deactivated_at: null
      },
      { onConflict: "code" }
    );
    if (error) return bad(error.message);
    return ok({ code, amount, rechargeRequired: recharge, userLimit: limit, active: true });
  }
  if (act === "giftcodes/set") {
    const code = String(body.code || "").trim().toUpperCase();
    if (!code) return bad("code required");
    const active = !!body.active;
    const { data, error } = await sb
      .from("g21_gift_codes")
      .update({ active, deactivated_at: active ? null : new Date().toISOString() })
      .eq("code", code)
      .select("code");
    if (error) return bad(error.message);
    if (!data?.length) return bad("code not found");
    return ok({ code, active });
  }

  // owner's hide-player desk: players parked here vanish from every
  // admin-role view and action; the owner keeps full sight and control
  if (act === "hide-players" || act === "hide-player" || act === "unhide-player" || act === "player-by-phone") {
    if (me.role !== "owner") return bad("this is managed by the owner only", 403);
    if (act === "player-by-phone") {
      const phone = String(body.phone || "").trim();
      if (!/^[\w-]{5,32}$/.test(phone)) return bad("phone required");
      const [{ data: u }, { data: w }] = await Promise.all([
        sb
          .from("g21_users")
          .select("phone, uid, nickname, auth_email, email, active, total_recharge")
          .eq("phone", phone)
          .maybeSingle(),
        sb.from("g21_wallets").select("balance").eq("phone", phone).maybeSingle()
      ]);
      if (!u) return bad("user not found");
      const { data: h } = await sb.from("g21_hidden_players").select("phone").eq("phone", phone).maybeSingle();
      return ok({
        phone: String(u.phone),
        uid: String((u as any).uid || ""),
        email: String((u as any).auth_email || (u as any).email || ""),
        nickname: String((u as any).nickname || ""),
        active: (u as any).active !== false,
        balance: Number((w as any)?.balance || 0),
        totalRecharge: Number((u as any).total_recharge || 0),
        hidden: !!(h as any)?.phone
      });
    }
    if (act === "hide-player" || act === "unhide-player") {
      const phone = String(body.phone || "").trim();
      if (!/^[\w-]{5,32}$/.test(phone)) return bad("phone required");
      const { data: u } = await sb.from("g21_users").select("phone").eq("phone", phone).maybeSingle();
      if (!u) return bad("user not found");
      if (act === "hide-player") {
        const { error } = await sb
          .from("g21_hidden_players")
          .upsert({ phone, hidden_by: me.username, hidden_at: new Date().toISOString() }, { onConflict: "phone" });
        if (error) return bad(error.message);
        return ok({ phone, hidden: true });
      }
      const { error } = await sb.from("g21_hidden_players").delete().eq("phone", phone);
      if (error) return bad(error.message);
      return ok({ phone, hidden: false });
    }
    const { data: hp } = await sb
      .from("g21_hidden_players")
      .select("phone, hidden_by, hidden_at")
      .order("hidden_at", { ascending: false });
    const phones = ((hp || []) as any[]).map((r) => String(r.phone));
    let users: any[] = [];
    let wallets: any[] = [];
    if (phones.length) {
      const [uRes, wRes] = await Promise.all([
        sb.from("g21_users").select("phone, uid, nickname, auth_email, email, active, total_recharge").in("phone", phones),
        sb.from("g21_wallets").select("phone, balance").in("phone", phones)
      ]);
      users = uRes.data || [];
      wallets = wRes.data || [];
    }
    const bal = new Map(wallets.map((r: any) => [String(r.phone), Number(r.balance)]));
    return ok({
      list: phones.map((p, i) => {
        const u: any = users.find((x: any) => String(x.phone) === p);
        return {
          phone: p,
          uid: String(u?.uid || ""),
          nickname: String(u?.nickname || ""),
          email: u ? String(u.auth_email || u.email || "") : "",
          active: u ? u.active !== false : false,
          balance: bal.get(p) || 0,
          totalRecharge: u ? Number(u.total_recharge || 0) : 0,
          hiddenBy: String(((hp as any[])[i] || {}).hidden_by || ""),
          hiddenAt: (hp as any[])[i]?.hidden_at ? fmtTime(new Date((hp as any[])[i].hidden_at)) : ""
        };
      })
    });
  }

  if (act === "bets") {
    // unified bet history: lottery orders (g21_orders: state 2 open, 0 loss,
    // 1 win) and mini-game rounds (g21_mini_rounds: "open" / "done")
    const hidden = await hiddenPhones();
    const kind = String(body.kind || "all");
    const res = String(body.res || "all");
    const q = String(body.q || "").trim().replace(/[,()%]/g, "");
    const game = String(body.game || "").trim();
    const page = Math.max(1, Number(body.page) || 1);
    const size = Math.min(100, Math.max(1, Number(body.size) || 30));
    const lotState = res === "win" ? 1 : res === "loss" ? 0 : res === "open" ? 2 : null;
    let lotF: any = hiddenNot(
      sb
        .from("g21_orders")
        .select("id, phone, game_code, issue_number, play_type, play_bet, amount, multiple, state, result_number, win_llose, created_at, settled_at"),
      hidden
    );
    if (lotState !== null) lotF = lotF.eq("state", lotState);
    if (q) lotF = lotF.eq("phone", q);
    if (game) lotF = lotF.eq("game_code", game);
    let miniF: any = hiddenNot(
      sb
        .from("g21_mini_rounds")
        .select("id, phone, game, stake, state, payout, win, data, created_at, ended_at"),
      hidden
    );
    if (res === "open") miniF = miniF.eq("state", "open");
    if (q) miniF = miniF.eq("phone", q);
    if (game) miniF = miniF.eq("game", game);
    const [lot, mini] = await Promise.all([
      lotF.order("id", { ascending: false }).limit(1000),
      miniF.order("id", { ascending: false }).limit(1000)
    ]);
    let rows: any[] = [];
    if (kind !== "mini") {
      rows = rows.concat(
        ((lot.data || []) as any[]).map((o) => ({
          kind: "lottery",
          phone: o.phone,
          game: o.game_code,
          issue: o.issue_number,
          bet: `${o.play_type} · ${o.play_bet ?? ""}`,
          stake: Number(o.amount) * Number(o.multiple),
          result: o.result_number ?? "",
          open: Number(o.state) === 2,
          win: Number(o.state) === 1,
          profit: Number(o.state) === 2 ? 0 : Number(o.win_llose),
          // IST like every other panel page: the raw created_at is UTC and
          // printed the panel 5h30m in the past
          time: fmtTime(new Date(o.created_at)),
          ts: new Date(o.created_at).getTime()
        }))
      );
    }
    if (kind !== "lottery") {
      rows = rows.concat(
        ((mini.data || []) as any[]).map((m) => ({
          kind: "mini",
          phone: m.phone,
          game: m.game,
          issue: "",
          bet:
            (m.data && m.data.pick ? String(m.data.pick) : m.data && m.data.multiplier ? "cashed @ " + m.data.multiplier : "—"),
          stake: Number(m.stake),
          result: m.data && m.data.roll != null ? String(m.data.roll) : "",
          open: m.state === "open",
          win: m.state === "done" && m.win === true,
          profit: m.state === "done" ? Number(m.payout) - Number(m.stake) : 0,
          time: fmtTime(new Date(m.created_at)),
          ts: new Date(m.created_at).getTime()
        }))
      );
    }
    if (res === "win") rows = rows.filter((x) => x.win);
    if (res === "loss") rows = rows.filter((x) => !x.open && !x.win);
    // newest first on the real timestamp (the display string is IST text now),
    // then drop the sort key so the panel gets the shape it expects
    rows.sort((a, b) => Number(b.ts || 0) - Number(a.ts || 0));
    rows.forEach((r) => { delete r.ts; });
    return ok({
      total: rows.length,
      list: rows.slice((page - 1) * size, page * size)
    });
  }

  if (act === "transfer") {
    // operator moves money between two user wallets (atomic in the RPC:
    // source is locked, destination is credited in the same transaction)
    const from = String(body.from || "").trim();
    const to = String(body.to || "").trim();
    const amount = Number(body.amount);
    const note = String(body.note || "").trim().slice(0, 80) || null;
    if (!/^[\w-]{5,32}$/.test(from) || !/^[\w-]{5,32}$/.test(to))
      return bad("from/to must be user phones");
    const hr = (await rejectIfHidden(from)) || (await rejectIfHidden(to));
    if (hr) return hr;
    if (!Number.isFinite(amount) || amount <= 0) return bad("amount must be positive");
    const { data, error } = await sb.rpc("g21_admin_transfer", {
      p_from: from,
      p_to: to,
      p_amount: amount,
      p_note: note,
      p_by: me.username
    });
    if (error) return bad(String(error.message));
    return ok({ ...(data as any) });
  }

  if (act === "transfers") {
    const q = String(body.q || "").trim().replace(/[,()%]/g, "");
    const page = Math.max(1, Number(body.page) || 1);
    const size = Math.min(100, Math.max(1, Number(body.size) || 25));
    const names = await ownerNames();
    const hidden = await hiddenPhones();
    // search happens in the query, before the page slice, or later pages would
    // be filtered down to nothing
    const mk = (head: boolean) => {
      let f: any = sb
        .from("g21_admin_transfers")
        .select(head ? "id" : "id, from_phone, to_phone, amount, note, created_by, created_at, balance_after", {
          count: "exact"
        })
        .order("id", { ascending: false });
      if (hidden.length)
        f = f
          .not("from_phone", "in.(" + hidden.map((n) => n.replace(/[(),|]/g, "")).join("|") + ")")
          .not("to_phone", "in.(" + hidden.map((n) => n.replace(/[(),|]/g, "")).join("|") + ")");
      f = excludeOwnerRows(f, "created_by", names);
      if (q) f = f.or(`from_phone.ilike.%${q}%,to_phone.ilike.%${q}%`);
      if (!head) f = f.range((page - 1) * size, page * size - 1);
      return f;
    };
    const [res, countRes] = await Promise.all([mk(false), mk(true)]);
    if (res.error) return bad(res.error.message);
    return ok({
      total: countRes.count || 0,
      list: ((res.data || []) as any[]).map((t) => ({
        id: Number(t.id),
        from: t.from_phone,
        to: t.to_phone,
        amount: Number(t.amount),
        note: t.note || "",
        by: t.created_by || "",
        avail: t.balance_after != null ? Number(t.balance_after) : null,
        time: fmtTime(new Date(t.created_at))
      }))
    });
  }

  if (act === "requests") {
    // every open money request in one queue: pending deposits, pending
    // withdrawals and USDT that landed without a matching order
    const hidden = await hiddenPhones();
    const PAY_NAMES: Record<number, string> = { 11: "USDT-TRC20", 110: "USDT-BEP20" };
    const WTYPES: Record<number, string> = { 1: "BANK CARD", 2: "UPI", 20: "UPI", 3: "USDT" };
    const [deps, wds, um] = await Promise.all([
      hiddenNot(
        sb
          .from("g21_deposits")
          .select("order_no, phone, amount, pay_id, created_at")
          .eq("state", 0)
          .order("id", { ascending: false })
          .limit(50),
        hidden
      ),
      hiddenNot(
        sb
          .from("g21_withdrawals")
          .select("order_no, phone, amount, withdraw_type, state, created_at")
          .in("state", [0, 3])
          .order("id", { ascending: false })
          .limit(50),
        hidden
      ),
      sb
        .from("g21_usdt_unmatched")
        .select("id, net, txid, amount, order_no, paid_at")
        .order("id", { ascending: false })
        .limit(20)
    ]);
    return ok({
      deposits: ((deps.data || []) as any[]).map((d) => ({
        orderNo: d.order_no,
        phone: d.phone,
        amount: Number(d.amount),
        pay: PAY_NAMES[Number(d.pay_id)] || "UPI",
        addTime: fmtTime(new Date(d.created_at))
      })),
      withdrawals: ((wds.data || []) as any[]).map((w) => ({
        orderNo: w.order_no,
        phone: w.phone,
        amount: Number(w.amount),
        type: WTYPES[Number(w.withdraw_type)] || "BANK CARD",
        state: Number(w.state),
        addTime: fmtTime(new Date(w.created_at))
      })),
      usdtUnmatched: ((um.data || []) as any[]).map((u) => ({
        net: u.net,
        txid: String(u.txid).slice(0, 14) + "…",
        amount: Number(u.amount),
        orderNo: u.order_no || "",
        paidAt: u.paid_at ? fmtTime(new Date(u.paid_at)) : ""
      }))
    });
  }

  // verify desk: the pending UPI-QR / UPI2-QR queue for one channel, plus the
  // day's accepted / rejected counters. Oldest first, so the deck works top-down.
  if (act === "verify") {
    const payId = Number(body.payId);
    if (![2, 13].includes(payId)) return bad("verify only handles the UPI-QR channels (2, 13)");
    // start of the IST day, same boundary the dashboard uses
    const ist = new Date(Date.now() + 19800000);
    const dayIso = new Date(ist.getFullYear(), ist.getMonth(), ist.getDate()).getTime() - 19800000;
    const dayStartIso = new Date(dayIso);
    const hidden = await hiddenPhones();
    const [pend, acc, rej, users] = await Promise.all([
      hiddenNot(
        sb
          .from("g21_deposits")
          .select("order_no, phone, amount, utr, created_at")
          .eq("pay_id", payId)
          .eq("state", 0)
          .order("id", { ascending: true })
          .limit(500),
        hidden
      ),
      hiddenNot(
        sb
          .from("g21_deposits")
          .select("amount")
          .eq("pay_id", payId)
          .eq("state", 1)
          .gte("processed_at", dayStartIso.toISOString())
          .limit(500),
        hidden
      ),
      hiddenNot(
        sb
          .from("g21_deposits")
          .select("amount")
          .eq("pay_id", payId)
          .eq("state", 2)
          .gte("processed_at", dayStartIso.toISOString())
          .limit(500),
        hidden
      ),
      sb.from("g21_users").select("phone, uid")
    ]);
    const uidMap = new Map(((users.data || []) as any[]).map((u) => [String(u.phone), u.uid || ""]));
    const psum = (rows: any[]) => Math.round(rows.reduce((s, r) => s + Number(r.amount ?? 0), 0) * 100) / 100;
    return ok({
      payId,
      pending: ((pend.data || []) as any[]).map((d) => ({
        orderNo: d.order_no,
        phone: d.phone,
        uid: uidMap.get(String(d.phone)) || "",
        utr: String(d.utr || ""),
        amount: Number(d.amount),
        addTime: fmtTime(new Date(d.created_at))
      })),
      acceptedToday: { count: (acc.data || []).length, amount: psum((acc.data || []) as any[]) },
      rejectedToday: { count: (rej.data || []).length, amount: psum((rej.data || []) as any[]) }
    });
  }

  if (act === "settings/get") {
    await Promise.all([loadDepositInfo(true), loadAutoState(true)]);
    const [gs, st] = await Promise.all([
      sb.from("game_state").select("auto_lowest, updated_at").maybeSingle(),
      sb.from("g21_admin_settings").select("key, value")
    ]);
    const masked = (((st.data || []) as any[]) || []).map((x) =>
      x.key === "admin_key" ? { key: x.key, value: "hidden" } : { key: x.key, value: x.value }
    );
    return ok({
      game: (gs.data as any) || null,
      settings: masked,
      deposit: { upi1: DEPOSIT.upi1, upi2: DEPOSIT.upi2, usdtTrc: DEPOSIT.trc, usdtBep: DEPOSIT.bep },
      siteBuild: await siteBuild(true)
    });
  }

  if (act === "settings/set") {
    const patch: any = {};
    if (typeof body.auto_lowest === "boolean") patch.auto_lowest = body.auto_lowest;
    if (!Object.keys(patch).length) return bad("nothing to set");
    patch.updated_at = new Date().toISOString();
    const { error } = await sb.from("game_state").update(patch).eq("id", true);
    if (error) return bad(error.message);
    await loadAutoState(true);
    // a settings change only reaches players whose app reloads: bump the build
    // stamp so every open tab picks the new configuration up
    const build = await bumpSiteBuild();
    return ok({ autoLowest: AUTO_ON, build });
  }

  // "Change deposit information": the four receiving channels the player pays
  // into. Each field is validated on the server so a typo can never print a
  // dead UPI handle or an address that sends USDT nowhere.
  if (act === "settings/deposit") {
    const upiRe = /^[A-Za-z0-9][A-Za-z0-9._-]{1,}@[A-Za-z]{2,}$/;
    const upi1 = String(body.upi1 ?? "").trim();
    const upi2 = String(body.upi2 ?? "").trim();
    const trc = String(body.usdtTrc ?? "").trim();
    const bep = String(body.usdtBep ?? "").trim();
    if (!upiRe.test(upi1)) return bad("UPI-QR: enter a valid UPI ID like name@bank");
    if (!upiRe.test(upi2)) return bad("UPI2-QR: enter a valid UPI ID like name@bank");
    if (!TRON_ADDR_RE.test(trc)) return bad("USDT-TRC: enter a valid TRC20 address (starts with T)");
    if (!EVM_ADDR_RE.test(bep)) return bad("USDT-BEP: enter a valid BEP20 address (0x + 40 hex)");
    for (const row of [
      { key: "deposit_upi1", value: upi1 },
      { key: "deposit_upi2", value: upi2 },
      { key: "deposit_usdt_trc", value: trc },
      { key: "deposit_usdt_bep", value: bep }
    ]) {
      const { error } = await sb.from("g21_admin_settings").upsert(row, { onConflict: "key" });
      if (error) return bad(error.message);
    }
    DEPOSIT = { upi1, upi2, trc, bep };
    DEPOSIT_AT = Date.now();
    applyDepositInfo();
    const build = await bumpSiteBuild();
    return ok({
      deposit: { upi1, upi2, usdtTrc: trc, usdtBep: bep },
      build
    });
  }

  // manual "refresh players now" button
  if (act === "settings/refresh") {
    const build = await bumpSiteBuild();
    return ok({ build });
  }

  // what auto-lowest would settle this round on right now (owner preview; it
  // reads open bets only and never stores or pays anything)
  if (act === "lottery/autoPreview") {
    const game = String(body.game || "").trim();
    const issue = String(body.issue || "").trim();
    if (!game || !issue) return bad("game and issue are required");
    const votes = await roundVotes(game, issue);
    if (!votes.length) return ok({ game, issue, result: "", payout: 0, bets: 0 });
    const pick = game === "4D" ? await autoPick4D(issue) : autoPick(game, Number(String(issue).slice(-8)), votes);
    if (!pick) return bad("no candidate outcome");
    const draw = customDraw(game, pick.result);
    return ok({
      game,
      issue,
      result: pick.result,
      payout: Math.round(pick.cost * 100) / 100,
      bets: votes.reduce((s, v) => s + v.n, 0),
      draw: draw ? { number: draw.number, premium: draw.premium, digits: draw.digits } : null
    });
  }

  // ---- Custom Result desk: the live board of every game ----
  if (act === "lottery/board") {
    const now = Date.now();
    // the operator must see exactly what settlement would pay on, so read fresh
    await loadOverrides(true);
    const counts = new Map<string, { players: number; bets: number; stake: number }>();
    try {
      const br: any = await sb.rpc("g21_round_board");
      for (const r of (br?.data || []) as any[])
        counts.set(String(r.game_code) + "|" + String(r.issue_number), {
          players: Number(r.players || 0),
          bets: Number(r.bets || 0),
          stake: Number(r.stake || 0)
        });
    } catch (e) {
      console.error("round board failed", e);
    }
    // every open bet on the round, grouped by market: the panel turns these into
    // the live vote bars (colour / big-small / odd-even / numbers)
    const votes = new Map<string, any[]>();
    try {
      const vr: any = await sb.rpc("g21_round_votes");
      for (const v of (vr?.data || []) as any[]) {
        const k = String(v.game_code) + "|" + String(v.issue_number);
        const arr = votes.get(k) || [];
        arr.push({ t: String(v.play_type), b: String(v.play_bet ?? ""), n: Number(v.bets || 0), s: Number(v.stake || 0) });
        votes.set(k, arr);
      }
    } catch (e) {
      console.error("round votes failed", e);
    }
    const durLabel = (code: string) => {
      const s = String(code.split("_")[1] || "");
      return s === "30S" ? "30s" : s.replace("M", "m").toLowerCase();
    };
    const mkRound = (code: string) => {
      const iv = Math.max(30000, intervalMin(code) * 60000);
      const seq = Math.floor(now / iv);
      const issue = issueNo(code, seq);
      const natural = drawFor(code, seq);
      const ov = OVERRIDES.get(code + "|" + issue) || "";
      const au = AUTO_CACHE.get(code + "|" + issue) || "";
      const draw = ov ? customDraw(code, ov) || natural : au ? customDraw(code, au) || natural : natural;
      const c = counts.get(code + "|" + issue) || { players: 0, bets: 0, stake: 0 };
      const fam = familyOf(code) || "WinGo";
      // MotoRace carries its finish order in premium; digits is only the winner
      const full = (o: any) => (fam === "MotoRace" ? String(o.premium || "").split(",").map(Number) : o.digits);
      return {
        code,
        kind: fam,
        name: gameDisplayName(code),
        duration: durLabel(code),
        issue,
        startAt: seq * iv,
        endAt: (seq + 1) * iv,
        natural: { number: natural.number, premium: natural.premium, color: natural.color, sum: natural.sum, digits: full(natural) },
        override: ov,
        auto: au,
        draw: { number: draw.number, premium: draw.premium, color: draw.color, sum: draw.sum, digits: full(draw) },
        players: c.players,
        bets: c.bets,
        stake: c.stake,
        votes: votes.get(code + "|" + issue) || [],
        canForce: true
      };
    };
    const mkGroup = (key: string, name: string, codes: string[]) => {
      const rounds = codes.map(mkRound);
      return {
        key,
        name,
        rounds,
        players: rounds.reduce((s, r) => s + r.players, 0),
        stake: rounds.reduce((s, r) => s + r.stake, 0)
      };
    };
    const groups: any[] = [
      mkGroup("WinGo", "WinGo", families.WinGo),
      mkGroup("TrxWinGo", "TRX WinGo", families.TrxWinGo),
      mkGroup("K3", "K3", families.K3),
      mkGroup("D5", "5D", families.D5),
      mkGroup("Bingo18", "Bingo18", families.Bingo18),
      mkGroup("MotoRace", "Moto Racing", families.MotoRace)
    ];
    // 4D draws three times a day on the IST calendar: the next draws
    try {
      const ist = new Date(now + 19800000);
      const base = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
      const four: any[] = [];
      for (let d = 0; d < 3 && four.length < 3; d++) {
        const day = new Date(base + d * 86400000);
        const date = fmtTime(day).slice(0, 10);
        for (let i = 0; i < FOURD_TIMES.length && four.length < 3; i++) {
          const at = Date.parse(date + "T" + FOURD_TIMES[i] + "Z") - 19800000;
          if (at <= now) continue;
          const issue = date.replace(/-/g, "") + "-" + (i + 1);
          const natural = fourDDigits(date, i + 1);
          const ov = OVERRIDES.get("4D|" + issue) || "";
          const od = ov ? customDraw("4D", ov) : null;
          const au = od ? "" : AUTO_CACHE.get("4D|" + issue) || "";
          const ad = au ? customDraw("4D", au) : null;
          const digits = od ? od.digits : ad ? ad.digits : natural;
          const c = counts.get("4D|" + issue) || { players: 0, bets: 0, stake: 0 };
          four.push({
            code: "4D",
            kind: "4D",
            name: "4D " + FOURD_TIMES[i].slice(0, 5),
            duration: FOURD_TIMES[i].slice(0, 5),
            issue,
            startAt: at,
            endAt: at,
            natural: { number: "", premium: natural.join(""), color: "", sum: natural.reduce((a, b) => a + b, 0), digits: natural },
            override: ov,
            auto: au,
            draw: { number: "", premium: digits.join(""), color: "", sum: digits.reduce((a, b) => a + b, 0), digits },
            players: c.players,
            bets: c.bets,
            stake: c.stake,
            votes: votes.get("4D|" + issue) || [],
            canForce: true
          });
        }
      }
      groups.push({
        key: "4D",
        name: "4D",
        rounds: four,
        players: four.reduce((s, r) => s + r.players, 0),
        stake: four.reduce((s, r) => s + r.stake, 0)
      });
    } catch (e) {
      console.error("4d board failed", e);
    }
    return ok({ now, groups, autoLowest: AUTO_ON });
  }
  if (act === "lottery/override") {
    await loadAutoState(true);
    if (AUTO_ON)
      return bad("Auto-lowest is ON — turn it off in Settings before setting custom results", 409);
    const game = String(body.game || "").trim();
    const issue = String(body.issue || "").trim();
    const result = String(body.result ?? "").trim();
    if (!game || !issue) return bad("game and issue are required");
    if (!familyOf(game) && game !== "4D") return bad("unknown game");
    const key = game + "|" + issue;
    // clearing an override puts the round back on its natural draw
    if (!result) {
      const { error } = await sb.from("g21_draw_overrides").delete().eq("game_code", game).eq("issue_number", issue);
      if (error) return bad(error.message);
      OVERRIDES.delete(key);
      OVERRIDES_AT = 0;
      await loadOverrides(true);
      return ok({ game, issue, result: "", cleared: true });
    }
    const draw = customDraw(game, result);
    if (!draw)
      return bad("result not valid for this game (WinGo: one digit, K3/Bingo18: a,b,c, D5: 5 digits, 4D: 4 digits, Moto: 10 places)");
    // a round that has already drawn cannot be rewritten
    if (game === "4D") {
      const m4 = /^(\d{4})(\d{2})(\d{2})-(\d)$/.exec(issue);
      if (m4) {
        const date = m4[1] + "-" + m4[2] + "-" + m4[3];
        const type = Number(m4[4]);
        const at = Date.parse(date + "T" + (FOURD_TIMES[type - 1] || "23:59:59") + "Z") - 19800000;
        if (Date.now() >= at) return bad("that round has already drawn");
      }
    } else {
      const seq = Number(String(issue).slice(-8));
      if (Number.isFinite(seq) && seqAt(game, Date.now()) > seq)
        return bad("that round has already drawn");
    }
    const { error } = await sb
      .from("g21_draw_overrides")
      .upsert(
        { game_code: game, issue_number: issue, result, set_by: me.username, set_at: new Date().toISOString() },
        { onConflict: "game_code,issue_number" }
      );
    if (error) return bad(error.message);
    OVERRIDES.set(key, result);
    OVERRIDES_AT = 0;
    await loadOverrides(true);
    return ok({ game, issue, result, draw: { number: draw.number, premium: draw.premium, color: draw.color, sum: draw.sum, digits: draw.digits } });
  }

  if (act === "lottery/open" || act === "lottery/customResult") {
    await loadAutoState(true);
    if (act === "lottery/customResult" && AUTO_ON)
      return bad("Auto-lowest is ON — turn it off in Settings before setting custom results", 409);
    const code = String(body.game || "").trim();
    const issue = String(body.issue || "").trim();
    if (!code || !issue) return bad("game and issue are required");
    const { data: pend } = await sb
      .from("g21_orders")
      .select("id, phone, play_type, play_bet, amount, multiple, rate")
      .eq("game_code", code)
      .eq("issue_number", issue)
      .eq("state", 2)
      .order("id", { ascending: true });
    const rows = (pend || []) as any[];
    if (act === "lottery/open") {
      return ok({
        totalStake: rows.reduce((s, o) => s + Number(o.amount) * Number(o.multiple), 0),
        list: rows.map((o) => ({
          id: Number(o.id),
          phone: o.phone,
          bet: `${o.play_type} · ${o.play_bet ?? ""}`,
          stake: Number(o.amount) * Number(o.multiple),
          rate: Number(o.rate)
        }))
      });
    }
    // force this issue to settle with the owner's result instead of the draw
    const draw = customDraw(code, String(body.result || ""));
    if (!draw) return bad("result not valid for this game (WinGo: one digit, K3/Bingo18: a,b,c, D5: 5 digits, 4D: 4 digits, Moto: 10 places)");
    if (!rows.length) return bad("no open bets for that issue");
    let wins = 0, losses = 0, failed = 0;
    for (const o of rows) {
      const seq = Number(String(issue).slice(-8));
      // 4D pays on its own coupon rules (4DPayN), not the lottery rate tables
      const rate =
        code === "4D"
          ? fourDRate(Number(String(o.play_type).replace("4DPay", "")) || 1, String(o.play_bet || ""), draw.digits)
          : payoutRate({ playType: o.play_type, playBet: o.play_bet ?? "" }, code, seq, draw);
      const stake = Number(o.amount) * Number(o.multiple);
      const payout = rate > 0 ? stake + Math.round(stake * (rate - 1) * payoutFee(code) * 100) / 100 : 0;
      const res: any = await sb.rpc("g21_settle", {
        p_id: o.id,
        p_state: rate > 0 ? 1 : 0,
        p_result: String(draw.number || draw.premium),
        p_win_llose: Math.round(payout * 100) - Math.round(stake * 100),
        p_payout: Math.round(payout * 100)
      });
      if (res.error || res.data === false) failed++;
      else if (rate > 0) wins++;
      else losses++;
    }
    return ok({
      result: String(draw.number || draw.premium),
      settled: rows.length - failed,
      wins,
      losses,
      failed
    });
  }

  return bad("unknown endpoint", 404);
}

const CORS: Record<string, string> = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  "Pragma": "no-cache",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS"
};

Deno.serve(async (req: Request) => {
  const u = new URL(req.url);
  let path = u.pathname;
  // Supabase hands the function the slug as the first path segment (/<slug>/...)
  const fnPrefix =
    path.match(/^\/functions\/v1\/[^/]+/) || path.match(/^\/g21games(?=\/|$)/);
  if (fnPrefix) path = path.slice(fnPrefix[0].length) || "/";
  for (const mk of ["/api/webapi/", "/api/Lottery/"]) {
    const i = path.indexOf(mk);
    if (i >= 0) { path = path.slice(i); break; }
  }
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  try {
    // every draw needs the server-only salt before any handler reads one, and
    // every recharge page needs the live receiving details
    await Promise.all([loadDrawSalt(), loadDepositInfo()]);
    // the month that just closed is settled lazily on the first request of the
    // day; it keeps running after the response so players are never delayed
    const vipSettle = maybeVipMaintenance();
    const edgeRuntime = (globalThis as any).EdgeRuntime;
    if (edgeRuntime && typeof edgeRuntime.waitUntil === "function")
      edgeRuntime.waitUntil(vipSettle);
    else await vipSettle;
    // fail closed: without the salt a draw would come from the public formula,
    // i.e. a player could work out the next result before betting on it
    if (!DRAW_SALT && path.startsWith("/api/Lottery/"))
      return json(
        { code: 1, msg: "Service is starting up, please refresh in a moment", data: null },
        503
      );
    // the player pages poll this stamp: a settings save bumps it and every open
    // tab reloads onto the new configuration (index.html / app.html script)
    if (path === "/api/site/version" || path === "/api/site/version/")
      return json({ code: 0, msg: "Succeed", data: { build: await siteBuild() }, serviceTime: Date.now() });
    // draw json files (the saas lobby reads /<lottery>/<gameCode>.json from /api/draw)
    const dj = path.replace(/^\/api\/draw/, "");
    const dm = dj.match(/^\/([A-Za-z0-9]+)\/([A-Za-z0-9_]+)\.json$/);
    if (dm && familyOf(dm[2]))
      return json(issueJson(dm[2]));
    const hm = dj.match(/^\/([A-Za-z0-9]+)\/([A-Za-z0-9_]+)\/GetHistoryIssuePage\.json$/);
    if (hm && familyOf(hm[2]))
      return json({
        code: 0,
        msg: "Succeed",
        msgCode: 0,
        serviceTime: Date.now(),
        data: await historyPage(
          hm[2],
          Number(u.searchParams.get("pageNo") || 1),
          Number(u.searchParams.get("pageSize") || 10)
        )
      });

    // NOTE: the old /api/predict and /api/debug routes were removed on purpose.
    // They handed out the upcoming draw for every game, which is exactly the
    // information a player must never be able to read before betting.

    // cron / manual kick for the USDT chain watcher (pg_cron calls this every
    // minute so a payment is credited even if nobody has a page open)
    if (path === "/api/usdt/watch" || path === "/api/usdt/watch/") {
      const out = await watchUsdt();
      return json({ code: 0, msg: "Succeed", data: out, serviceTime: Date.now() });
    }

    // support tool: credit an order against a transfer the watcher could not
    // read (wrong amount paid, off-chain bridge, late payment). Admin key only.
    // It goes through the same matcher, so an order can still only be paid once.
    if (path === "/api/usdt/ingest" || path === "/api/usdt/ingest/") {
      const ab: any = req.method === "POST" ? await req.json().catch(() => ({})) : {};
      const { data: ak } = await sb
        .from("g21_admin_settings")
        .select("value")
        .eq("key", "admin_key")
        .maybeSingle();
      const key = String((ak as any)?.value?.key || "");
      if (!key || ab.key !== key) return json({ code: 4, msg: "invalid admin key", data: null });
      const net = String(ab.net || "trc20").toLowerCase();
      const qty = Number(ab.amount || 0);
      const txid = String(ab.txid || "").trim();
      if (!txid || !(qty > 0)) return json({ code: 1, msg: "txid and amount are required", data: null });
      const { data: openRows } = await sb
        .from("g21_deposits")
        .select("id, phone, order_no, amount, usdt_qty, pay_id, created_at, state, proof_at")
        .in("pay_id", [11, 110])
        .in("state", [0, 2])
        .is("chain_tx", null)
        .gte("created_at", new Date(Date.now() - USDT_LOOKBACK_MS).toISOString())
        .order("created_at", { ascending: true })
        .limit(300);
      const credited = await matchUsdtPays(
        [{ net, txid, from: String(ab.from || "support"), qty, at: Number(ab.at) || Date.now() }],
        (openRows || []).filter((o: any) => Number(o.usdt_qty) > 0)
      );
      return json({ code: 0, msg: "Succeed", data: { credited }, serviceTime: Date.now() });
    }

    if (path.startsWith("/api/adminsite/")) {
      return json(await adminsite(path, req));
    }

    if (path.startsWith("/api/mini/")) {
      const act = path.slice("/api/mini/".length).replace(/\/$/, "");
      let body: any = {};
      if (req.method === "POST") body = await req.json().catch(() => ({}));
      const data = await miniMethod(act, body, await phoneFrom(req));
      return json(data);
    }

    if (path.startsWith("/api/Lottery/")) {
      const m = path.split("/")[3];
      let body: any = {};
      if (req.method === "POST") body = await req.json().catch(() => ({}));
      const phone = await phoneFrom(req);
      const data = await lotteryMethod(m, u, body, phone);
      if (data && typeof data === "object" && "code" in data && (data as any).code !== 0)
        return json({ code: (data as any).code, msg: (data as any).msg || "fail", data: null, serviceTime: Date.now() });
      return json(lotEnv(data ?? null));
    }

    if (path === "/api/admin/config" || path === "/api/admin/save") {
      const ab: any = req.method === "POST" ? await req.json().catch(() => ({})) : {};
      const { data: ak } = await sb.from("g21_admin_settings").select("value").eq("key", "admin_key").maybeSingle();
      const key = String((ak as any)?.value?.key || "");
      if (!key || ab.key !== key) return json({ code: 4, msg: "invalid admin key", data: null });
      if (path === "/api/admin/config") {
        const { data: set } = await sb.from("g21_admin_settings").select("key, value");
        const map: any = {};
        for (const s of (set || []) as any[]) map[s.key] = s.value;
        return json({
          code: 0,
          msg: "Succeed",
          data: {
            invited: map.wheel_invited || WHEEL_PRIZES,
            money: map.wheel_money || defaultMoneyTable(),
            vipLadder: VIP_LADDER,
            accountLimits: {
              upi: 1,
              bank: 1,
              usdt: 1,
              note: "one account per section; Change account mails a confirmation link, then the old details are cleared"
            },
            serviceNowTime: fmtTime(new Date())
          },
          serviceTime: Date.now()
        });
      }
      const okList = (v: any) =>
        Array.isArray(v) &&
        v.length >= 2 &&
        v.length <= 12 &&
        v.every((x: any) => x && typeof x.amount === "number" && x.amount >= 0 && typeof x.weight === "number" && x.weight >= 0);
      if (ab.invited !== undefined && !okList(ab.invited))
        return json({ code: 1, msg: "bad invited wheel table", data: null });
      if (ab.money !== undefined && !okList(ab.money))
        return json({ code: 1, msg: "bad money wheel table", data: null });
      const ups: any[] = [];
      if (ab.invited !== undefined) ups.push({ key: "wheel_invited", value: ab.invited });
      if (ab.money !== undefined) ups.push({ key: "wheel_money", value: ab.money });
      if (!ups.length) return json({ code: 1, msg: "nothing to save", data: null });
      const res = await sb.from("g21_admin_settings").upsert(ups, { onConflict: "key" });
      if (res.error) return json({ code: 1, msg: res.error.message, data: null });
      return json({ code: 0, msg: "Succeed", data: { saved: ups.map((x) => x.key) }, serviceTime: Date.now() });
    }

    if (path === "/api/admin/orders" || path === "/api/admin/order/set") {
      const ab: any = req.method === "POST" ? await req.json().catch(() => ({})) : {};
      const { data: ak } = await sb.from("g21_admin_settings").select("value").eq("key", "admin_key").maybeSingle();
      const key = String((ak as any)?.value?.key || "");
      if (!key || ab.key !== key) return json({ code: 4, msg: "invalid admin key", data: null });
      if (path === "/api/admin/orders") {
        const [deps, wds] = await Promise.all([
          sb.from("g21_deposits").select("*").in("state", [0, 2]).order("id", { ascending: false }).limit(50),
          sb.from("g21_withdrawals").select("*").in("state", [0, 3]).order("id", { ascending: false }).limit(50)
        ]);
        return json({
          code: 0,
          msg: "Succeed",
          data: {
            deposits: ((deps.data || []) as any[]).map((d: any) => ({
              orderNo: d.order_no,
              phone: d.phone,
              amount: Number(d.amount),
              payId: Number(d.pay_id),
              state: Number(d.state),
              utr: d.utr || "",
              proofKind: d.proof_kind || "",
              proofAt: d.proof_at ? fmtTime(new Date(d.proof_at)) : "",
              addTime: fmtTime(new Date(d.created_at))
            })),
            withdrawals: ((wds.data || []) as any[]).map((w: any) => ({
              orderNo: w.order_no,
              phone: w.phone,
              amount: Number(w.amount),
              withdrawType: Number(w.withdraw_type),
              state: Number(w.state),
              account: w.account || "",
              remark: w.remark || "",
              addTime: fmtTime(new Date(w.created_at))
            })),
            serviceNowTime: fmtTime(new Date())
          },
          serviceTime: Date.now()
        });
      }
      // /api/admin/order/set — move an order to a terminal state:
      // deposit 1 = force-complete (credits), 2 = failed, 6 = cancelled;
      // withdrawal 0/3 = processing states, 1 = paid out, 2 = rejected
      // (a rejection refunds the debit made at request time)
      const kind = ab.kind === "withdrawal" ? "withdrawal" : "deposit";
      const orderNo = String(ab.orderNo || "").trim();
      const st = Number(ab.state);
      if (!orderNo) return json({ code: 1, msg: "orderNo required", data: null });
      if (kind === "deposit") {
        if (![1, 2, 6].includes(st)) return json({ code: 1, msg: "deposit state must be 1, 2 or 6", data: null });
        if (st === 1) {
          const { data: row } = await sb
            .from("g21_deposits")
            .select("phone, id, state")
            .eq("order_no", orderNo)
            .maybeSingle();
          if (!row) return json({ code: 1, msg: "order not found", data: null });
          if (Number((row as any).state) !== 0)
            return json({ code: 1, msg: "order already settled", data: null });
          const res: any = await sb.rpc("g21_deposit_settle", {
            p_phone: String((row as any).phone),
            p_order: orderNo
          });
          if (res.error || res.data?.ok === false)
            return json({ code: 1, msg: res.error?.message || res.data?.error || "settle failed", data: null });
          return json({ code: 0, msg: "Succeed", data: { ok: true }, serviceTime: Date.now() });
        }
        const { error } = await sb
          .from("g21_deposits")
          .update({ state: st })
          .eq("order_no", orderNo)
          .in("state", [0, 2]);
        if (error) return json({ code: 1, msg: error.message, data: null });
      } else {
        // any C2C state can be set from the panel (0..14); the terminal
        // refusal states refund the amount that was debited at request time
        if (!(st >= 0 && st <= 14)) return json({ code: 1, msg: "withdrawal state must be 0..14", data: null });
        const { data: row } = await sb
          .from("g21_withdrawals")
          .select("id, phone, amount, state, refunded_at, withdraw_type")
          .eq("order_no", orderNo)
          .maybeSingle();
        if (!row) return json({ code: 1, msg: "order not found", data: null });
        const from = Number((row as any).state);
        if ([2, 5, 6, 7, 10].includes(st) && ![2, 5, 6, 7, 10].includes(from))
          await refundWithdrawalRow(row);
        // a UPI (C2C) payout is final the moment the operator marks it paid:
        // state 1 is "confirming", where the player had to confirm receipt, so
        // a payout lands on 4 (Completed) instead and no confirmation is asked
        const next = st === 1 && Number((row as any).withdraw_type) === 20 ? 4 : st;
        const { error } = await sb
          .from("g21_withdrawals")
          .update({ state: next, last_update_time: new Date().toISOString() })
          .eq("order_no", orderNo);
        if (error) return json({ code: 1, msg: error.message, data: null });
      }
      return json({ code: 0, msg: "Succeed", data: { ok: true }, serviceTime: Date.now() });
    }

    if (path.startsWith("/ar-wallet/")) {
      const out = await arWalletRoute(req, u, path);
      if (out) return out;
      return json({ code: "0", msg: "not found", data: null }, 404);
    }

    if (path === "/api/account/change" || path === "/api/account/change/") {
      return json(await accountChangeApi(req));
    }

    if (path.startsWith("/api/webapi/")) {
      const m = path.slice("/api/webapi/".length);
      const phone = await phoneFrom(req);
      const multipart = (req.headers.get("content-type") || "").includes("multipart/form-data");
      let body: any = {};
      if (!multipart && req.method === "POST") body = await req.json().catch(() => ({}));
      const special = await webapiSpecial(m, { req, phone, body, multipart });
      if (special) return json(special);
      const out = await webapiMethod(m, body, phone);
      return json(out);
    }

    return json({ code: 404, msg: "not found" }, 404);
  } catch (e) {
    console.error("g21 error", e);
    return json({ code: 1, msg: String(e?.message || e) }, 500);
  }
});

function json(obj: any, status = 200): Response {
  return new Response(JSON.stringify(obj), { status, headers: CORS });
}
