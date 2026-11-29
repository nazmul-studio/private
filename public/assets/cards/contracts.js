/**
 * PRIVATE VOLT — CARD VAULT ARCHITECTURAL CONTRACTS
 * 
 * Strict Frontend-Only Data Contracts & Complete 47 Card-Type Catalog.
 * Zero mock data. Truthful initial empty states.
 * Ready for future secure server-side encryption and biometric authentication.
 */

/**
 * Complete 47 Card Types organized into 6 Categories (A through F)
 * Exactly as specified in Section 5 of the requirements.
 */
export const CARD_CATEGORIES = [
  { id: 'banking', name: 'Banking & Payment', group: 'A', icon: 'credit-card', color: '#3985FF' },
  { id: 'digital', name: 'Digital & Online Payment', group: 'B', icon: 'zap', color: '#16B8D4' },
  { id: 'gift', name: 'Gift & Store Cards', group: 'C', icon: 'gift', color: '#F2AD45' },
  { id: 'membership', name: 'Membership & Loyalty', group: 'D', icon: 'award', color: '#795CFF' },
  { id: 'travel', name: 'Travel & Transportation', group: 'E', icon: 'compass', color: '#20C982' },
  { id: 'custom', name: 'Personal & Custom', group: 'F', icon: 'user', color: '#ED727C' }
];

export const CARD_TYPES = [
  // A. Banking & Payment Cards (13 types)
  { id: 'debit', categoryId: 'banking', name: 'Debit Card', formType: 'banking', defaultNetwork: 'visa', icon: 'credit-card', description: 'Direct checking/savings account payment card' },
  { id: 'credit', categoryId: 'banking', name: 'Credit Card', formType: 'banking', defaultNetwork: 'mastercard', icon: 'credit-card', description: 'Revolving credit payment facility card' },
  { id: 'prepaid', categoryId: 'banking', name: 'Prepaid Card', formType: 'banking', defaultNetwork: 'visa', icon: 'credit-card', description: 'Pre-funded stored value payment card' },
  { id: 'virtual_debit', categoryId: 'banking', name: 'Virtual Debit Card', formType: 'banking', defaultNetwork: 'visa', icon: 'zap', description: 'Digital-only debit card linked to deposit balance' },
  { id: 'virtual_credit', categoryId: 'banking', name: 'Virtual Credit Card', formType: 'banking', defaultNetwork: 'mastercard', icon: 'zap', description: 'Digital-only credit card with dynamic parameters' },
  { id: 'forex', categoryId: 'banking', name: 'Forex Card', formType: 'banking', defaultNetwork: 'visa', icon: 'globe', description: 'Foreign exchange multi-currency travel balance card' },
  { id: 'multi_currency', categoryId: 'banking', name: 'Multi-Currency Card', formType: 'banking', defaultNetwork: 'mastercard', icon: 'globe', description: 'Unified multi-currency account card' },
  { id: 'charge', categoryId: 'banking', name: 'Charge Card', formType: 'banking', defaultNetwork: 'amex', icon: 'credit-card', description: 'Pay-in-full monthly charge account card' },
  { id: 'secured_credit', categoryId: 'banking', name: 'Secured Credit Card', formType: 'banking', defaultNetwork: 'visa', icon: 'shield', description: 'Collateral-backed credit builder card' },
  { id: 'business_debit', categoryId: 'banking', name: 'Business Debit Card', formType: 'banking', defaultNetwork: 'visa', icon: 'briefcase', description: 'Corporate entity checking account card' },
  { id: 'business_credit', categoryId: 'banking', name: 'Business Credit Card', formType: 'banking', defaultNetwork: 'mastercard', icon: 'briefcase', description: 'Corporate expense and credit facility card' },
  { id: 'corporate', categoryId: 'banking', name: 'Corporate Card', formType: 'banking', defaultNetwork: 'amex', icon: 'building', description: 'Enterprise employee procurement and expense card' },
  { id: 'supplementary', categoryId: 'banking', name: 'Supplementary / Additional Card', formType: 'banking', defaultNetwork: 'visa', icon: 'users', description: 'Secondary authorized user card on primary account' },

  // B. Digital & Online Payment Cards (6 types)
  { id: 'digital_payment', categoryId: 'digital', name: 'Digital Payment Card', formType: 'banking', defaultNetwork: 'visa', icon: 'smartphone', description: 'Tokenized mobile wallet card (Apple/Google Pay)' },
  { id: 'online_shopping', categoryId: 'digital', name: 'Online Shopping Card', formType: 'banking', defaultNetwork: 'mastercard', icon: 'shopping-bag', description: 'Dedicated card restricted to e-commerce merchants' },
  { id: 'intl_payment', categoryId: 'digital', name: 'International Payment Card', formType: 'banking', defaultNetwork: 'visa', icon: 'globe', description: 'Cross-border transaction card with zero FX fees' },
  { id: 'disposable_virtual', categoryId: 'digital', name: 'Disposable Virtual Card', formType: 'banking', defaultNetwork: 'visa', icon: 'refresh-cw', description: 'Auto-rotating card numbers for untrusted merchants' },
  { id: 'single_use', categoryId: 'digital', name: 'Single-Use Card', formType: 'banking', defaultNetwork: 'mastercard', icon: 'shield-alert', description: 'Self-destroying virtual card after single charge' },
  { id: 'subscription_payment', categoryId: 'digital', name: 'Subscription Payment Card', formType: 'banking', defaultNetwork: 'visa', icon: 'calendar', description: 'Merchant-locked card with custom monthly spend limits' },

  // C. Gift & Store Cards (5 types)
  { id: 'gift_card', categoryId: 'gift', name: 'Gift Card', formType: 'gift', defaultNetwork: 'other', icon: 'gift', description: 'Pre-loaded merchant or network gift voucher' },
  { id: 'prepaid_gift', categoryId: 'gift', name: 'Prepaid Gift Card', formType: 'gift', defaultNetwork: 'visa', icon: 'gift', description: 'Open-loop prepaid debit gift card' },
  { id: 'store_gift', categoryId: 'gift', name: 'Store Gift Card', formType: 'gift', defaultNetwork: 'other', icon: 'shopping-cart', description: 'Closed-loop retailer specific balance card' },
  { id: 'egift_card', categoryId: 'gift', name: 'E-Gift Card', formType: 'gift', defaultNetwork: 'other', icon: 'mail', description: 'Digital barcode / coupon code voucher card' },
  { id: 'shopping_voucher', categoryId: 'gift', name: 'Shopping Voucher Card', formType: 'gift', defaultNetwork: 'other', icon: 'tag', description: 'Discount promotional redemption voucher' },

  // D. Membership & Loyalty Cards (8 types)
  { id: 'membership_card', categoryId: 'membership', name: 'Membership Card', formType: 'membership', defaultNetwork: 'other', icon: 'award', description: 'Club, gym, or association membership credentials' },
  { id: 'loyalty_card', categoryId: 'membership', name: 'Loyalty Card', formType: 'membership', defaultNetwork: 'other', icon: 'heart', description: 'Retailer reward points and customer tier card' },
  { id: 'rewards_card', categoryId: 'membership', name: 'Rewards Card', formType: 'membership', defaultNetwork: 'other', icon: 'star', description: 'Cashback and partner reward tracking card' },
  { id: 'points_card', categoryId: 'membership', name: 'Points Card', formType: 'membership', defaultNetwork: 'other', icon: 'database', description: 'Frequent shopper points accumulation card' },
  { id: 'club_membership', categoryId: 'membership', name: 'Club Membership Card', formType: 'membership', defaultNetwork: 'other', icon: 'users', description: 'Private social, athletic, or golf club badge' },
  { id: 'premium_membership', categoryId: 'membership', name: 'Premium Membership Card', formType: 'membership', defaultNetwork: 'other', icon: 'zap', description: 'VIP tier priority access membership' },
  { id: 'sub_membership', categoryId: 'membership', name: 'Subscription Membership Card', formType: 'membership', defaultNetwork: 'other', icon: 'repeat', description: 'Digital SaaS or physical subscription access card' },
  { id: 'customer_id', categoryId: 'membership', name: 'Customer ID Card', formType: 'membership', defaultNetwork: 'other', icon: 'user-check', description: 'Client account identification barcode card' },

  // E. Travel & Transportation Cards (9 types)
  { id: 'travel_card', categoryId: 'travel', name: 'Travel Card', formType: 'membership', defaultNetwork: 'other', icon: 'compass', description: 'General travel companion and booking pass' },
  { id: 'transit_card', categoryId: 'travel', name: 'Transit Card', formType: 'membership', defaultNetwork: 'other', icon: 'navigation', description: 'Urban public transit contactless NFC card' },
  { id: 'metro_card', categoryId: 'travel', name: 'Metro Card', formType: 'membership', defaultNetwork: 'other', icon: 'map-pin', description: 'Subway / underground commuter transit card' },
  { id: 'bus_card', categoryId: 'travel', name: 'Bus Card', formType: 'membership', defaultNetwork: 'other', icon: 'truck', description: 'Regional bus fleet passenger card' },
  { id: 'frequent_flyer', categoryId: 'travel', name: 'Airline Frequent Flyer Card', formType: 'membership', defaultNetwork: 'other', icon: 'send', description: 'Airline alliance tier status and miles card' },
  { id: 'hotel_membership', categoryId: 'travel', name: 'Hotel Membership Card', formType: 'membership', defaultNetwork: 'other', icon: 'home', description: 'Hospitality chain loyalty and room key card' },
  { id: 'lounge_card', categoryId: 'travel', name: 'Airport Lounge Card', formType: 'membership', defaultNetwork: 'other', icon: 'coffee', description: 'Priority Pass / lounge access credential' },
  { id: 'fuel_card', categoryId: 'travel', name: 'Fuel Card', formType: 'banking', defaultNetwork: 'other', icon: 'droplet', description: 'Fleet or personal petrol station charge card' },
  { id: 'toll_card', categoryId: 'travel', name: 'Toll Card', formType: 'membership', defaultNetwork: 'other', icon: 'tag', description: 'Electronic toll collection transponder / pass' },

  // F. Other Personal & Custom Cards (6 types)
  { id: 'insurance_card', categoryId: 'custom', name: 'Insurance Card', formType: 'custom', defaultNetwork: 'other', icon: 'shield', description: 'Health, automotive, or property policy card' },
  { id: 'healthcare_card', categoryId: 'custom', name: 'Healthcare Membership Card', formType: 'custom', defaultNetwork: 'other', icon: 'activity', description: 'Hospital, clinic, or medical group membership' },
  { id: 'student_card', categoryId: 'custom', name: 'Education / Student Card', formType: 'custom', defaultNetwork: 'other', icon: 'book', description: 'University or school student identification' },
  { id: 'library_card', categoryId: 'custom', name: 'Library Card', formType: 'membership', defaultNetwork: 'other', icon: 'bookmark', description: 'Public or institutional library borrowing card' },
  { id: 'event_access', categoryId: 'custom', name: 'Event Access Card', formType: 'custom', defaultNetwork: 'other', icon: 'key', description: 'Conference badge or VIP pass credentials' },
  { id: 'custom_card', categoryId: 'custom', name: 'Custom Card', formType: 'custom', defaultNetwork: 'other', icon: 'sliders', description: 'Free-form custom card with user-defined fields' }
];

/**
 * Supported Card Networks
 */
export const CARD_NETWORKS = [
  { id: 'visa', name: 'Visa', badge: 'VISA', color: '#1A1F71' },
  { id: 'mastercard', name: 'Mastercard', badge: 'MC', color: '#EB001B' },
  { id: 'amex', name: 'American Express', badge: 'AMEX', color: '#2E77BC' },
  { id: 'discover', name: 'Discover', badge: 'DISC', color: '#FF6000' },
  { id: 'unionpay', name: 'UnionPay', badge: 'UPI', color: '#007988' },
  { id: 'jcb', name: 'JCB', badge: 'JCB', color: '#0F75BC' },
  { id: 'diners', name: 'Diners Club', badge: 'DINERS', color: '#004B87' },
  { id: 'other', name: 'Other / Custom', badge: 'CARD', color: '#343E50' }
];

/**
 * Premium Digital Card Visual Themes
 */
export const CARD_THEMES = [
  { id: 'obsidian', name: 'Classic Obsidian', bgClass: 'from-[#171B25] via-[#242B39] to-[#0D1117]', border: '#343E50', text: '#F1F3F7', accent: '#3985FF' },
  { id: 'sapphire', name: 'Sapphire Blue', bgClass: 'from-[#0D2447] via-[#153A6E] to-[#0A192F]', border: '#1E4976', text: '#F1F3F7', accent: '#3985FF' },
  { id: 'emerald', name: 'Emerald Teal', bgClass: 'from-[#0A2E20] via-[#104832] to-[#071D14]', border: '#1C5B42', text: '#F1F3F7', accent: '#20C982' },
  { id: 'indigo', name: 'Rich Indigo', bgClass: 'from-[#1E123E] via-[#2F1F5E] to-[#120B25]', border: '#3C2875', text: '#F1F3F7', accent: '#795CFF' },
  { id: 'crimson', name: 'Velvet Crimson', bgClass: 'from-[#3A0F15] via-[#5A1721] to-[#20080B]', border: '#6A202A', text: '#F1F3F7', accent: '#ED727C' },
  { id: 'gold', name: 'Royal Gold', bgClass: 'from-[#332508] via-[#4D390E] to-[#1C1404]', border: '#664B13', text: '#F1F3F7', accent: '#F2AD45' },
  { id: 'ash', name: 'Platinum Ash', bgClass: 'from-[#2B3343] via-[#374154] to-[#1C2230]', border: '#4B5870', text: '#F1F3F7', accent: '#A5AFBF' },
  { id: 'cyber', name: 'Cyber Cyan', bgClass: 'from-[#0A2633] via-[#103D52] to-[#061820]', border: '#165E7E', text: '#F1F3F7', accent: '#16B8D4' }
];

/**
 * Factory for creating fresh, empty Card Vault state.
 * Strictly adheres to ZERO MOCK DATA policy.
 */
export function createInitialCardVaultState() {
  return {
    cards: [], // Array of user-created cards in session
    activeSubTab: 'dashboard', // 'dashboard' | 'all' | 'categories' | 'security' | 'activity' | 'settings'
    activeTypeFilter: 'all', // 'all' or card category/type id
    searchQuery: '',
    sortOrder: 'recent', // 'recent' | 'name' | 'type' | 'bank'
    viewMode: 'grid', // 'grid' | 'list'
    activeCardId: null, // For Card Details modal
    isVaultLocked: false,
    selectedCategory: 'all',
    filterTag: null,
    showFavoritesOnly: false,
    biometrics: {
      available: false,
      faceIdEnabled: false,
      fingerprintEnabled: false,
      statusLabel: 'Not configured / Backend required'
    },
    securityOverview: {
      vaultLockStatus: 'Unlocked (Frontend Session)',
      biometricStatus: 'Not configured',
      deviceSecurity: 'Web Crypto Sandbox',
      lastUnlock: 'Current Session',
      failedAttempts: 0,
      recoveryPolicy: '48 Hours (Backend Enforced)'
    }
  };
}

/**
 * Mask card number helper: keeps last 4 digits visible, masks the rest.
 * e.g., "4532 1234 5678 9012" -> "•••• •••• •••• 9012"
 */
export function maskCardNumber(num) {
  if (!num || typeof num !== 'string') return '•••• •••• •••• ••••';
  const clean = num.replace(/\s+/g, '');
  if (clean.length < 4) return '•••• •••• •••• ••••';
  const last4 = clean.slice(-4);
  return `•••• •••• •••• ${last4}`;
}
