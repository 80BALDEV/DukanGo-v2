export type NotifyPortal = 'customer' | 'shopkeeper' | 'rider';
export type NotifySlot = 'morning' | 'evening';

export interface FunnyMessageItem {
  id: string;
  title: string;
  body: string;
  slot: NotifySlot;
  portal: NotifyPortal;
  isBonus?: boolean;
}

export interface SlotScheduleMeta {
  slot: NotifySlot;
  label: string;
  timeLabel: string;
  startMinutesIst: number; // minutes since 00:00 IST
  endMinutesIst: number;   // inclusive window for in-app trigger
  firebaseTime: string;
}

/**
 * Early-launch anti-spam schedule (IST / Asia/Kolkata):
 * - Morning: 9:30 AM IST (window 09:30 – 12:30 for in-app greeting)
 * - Evening: 5:30 PM IST (window 17:30 – 20:30 for in-app greeting)
 * - Quiet hours: No notifications between 20:31 – 09:29 IST or midday gap.
 * - Hard cap: max 1 reminder per slot per day (max 2/day total).
 */
export const NOTIFY_SLOT_SCHEDULE: Record<NotifySlot, SlotScheduleMeta> = {
  morning: {
    slot: 'morning',
    label: 'Subah (Morning)',
    timeLabel: '9:30 AM IST',
    startMinutesIst: 9 * 60 + 30,
    endMinutesIst: 12 * 60 + 30,
    firebaseTime: '09:30',
  },
  evening: {
    slot: 'evening',
    label: 'Shaam (Evening)',
    timeLabel: '5:30 PM IST',
    startMinutesIst: 17 * 60 + 30,
    endMinutesIst: 20 * 60 + 30,
    firebaseTime: '17:30',
  },
};

export const PORTAL_NOTIFY_META: Record<
  NotifyPortal,
  {
    label: string;
    shortLabel: string;
    topic: string;
    appId: string;
    emoji: string;
  }
> = {
  customer: {
    label: 'Customer App',
    shortLabel: 'Customer',
    topic: 'dukango-customer',
    appId: 'in.dukango.customer',
    emoji: '🛒',
  },
  shopkeeper: {
    label: 'Shopkeeper / Partner App',
    shortLabel: 'Partner',
    topic: 'dukango-partner',
    appId: 'in.dukango.partner',
    emoji: '🏪',
  },
  rider: {
    label: 'Rider App',
    shortLabel: 'Rider',
    topic: 'dukango-rider',
    appId: 'in.dukango.rider',
    emoji: '🛵',
  },
};

export const FUNNY_NOTIFICATIONS: Record<NotifyPortal, Record<NotifySlot, FunnyMessageItem[]>> = {
  customer: {
    morning: [
      {
        id: 'cust-m-1',
        portal: 'customer',
        slot: 'morning',
        title: 'Good Morning Rewari! ☕',
        body: 'Good Morning Rewari! Chai ban gayi ya doodh-bread ke liye abhi bhi soch rahe ho? DukanGo khul gaya hai, mangwa lo.',
      },
      {
        id: 'cust-m-2',
        portal: 'customer',
        slot: 'morning',
        title: 'Aaj No Tension Morning 😌',
        body: 'Subah ka kaam bhaari lag raha hai? Aaj ghar ke samaan ki chinta chhodo, bas phone uthao aur order daalo.',
      },
      {
        id: 'cust-m-3',
        portal: 'customer',
        slot: 'morning',
        title: 'Uth Gaye? 🌅',
        body: 'Uth gaye? Aaj ki shopping list taiyar hai ya hum yaad dilayein? DukanGo din bhar aapki seva mein haazir hai.',
      },
      {
        id: 'cust-m-4',
        portal: 'customer',
        slot: 'morning',
        title: 'Chini Khatam Hone Se Pehle! 😉',
        body: 'Mummy ne kuch mangwaya aur aap bhool gaye? Koi nahi, hum kisi ko nahi batayenge—chupke se DukanGo se order kar lo.',
        isBonus: true,
      },
    ],
    evening: [
      {
        id: 'cust-e-1',
        portal: 'customer',
        slot: 'evening',
        title: 'Shaam Ho Gayi! 🌆',
        body: 'Shaam ho gayi, dukaan band hone se pehle dekh lo—raat ke liye kuch chahiye toh abhi mangwa lo!',
      },
      {
        id: 'cust-e-2',
        portal: 'customer',
        slot: 'evening',
        title: 'Aaj Ka Last Call! ⏰',
        body: 'Aaj ka last call! Koi samaan bhool gaye ho toh abhi DukanGo pe order kar do, kal tak intezar mat karo.',
      },
      {
        id: 'cust-e-3',
        portal: 'customer',
        slot: 'evening',
        title: 'Thak Gaye? Aaram Karo 🛋️',
        body: 'Office/Kaam se ghar aake thak gaye? Bahar jaane ki zaroorat nahi, shaam ki zaroorat ka samaan seedha ghar pe.',
      },
      {
        id: 'cust-e-4',
        portal: 'customer',
        slot: 'evening',
        title: 'Mehmaan Aane Wale Hain? 😅',
        body: 'Achanak mehmaan ya chai-snacks ki demand aa gayi? Dhoop-bheed chhodo, Rewari ki apni dukaanein bas ek tap door.',
        isBonus: true,
      },
    ],
  },
  shopkeeper: {
    morning: [
      {
        id: 'shop-m-1',
        portal: 'shopkeeper',
        slot: 'morning',
        title: 'Suprabhat Ji! Shutter Up 🏪',
        body: "Suprabhat ji! Chai pi li? Chalo ab dukaan ka shutter aur DukanGo app dono 'Online' kar do, customer aa rahe hain.",
      },
      {
        id: 'shop-m-2',
        portal: 'shopkeeper',
        slot: 'morning',
        title: 'Pehli Bohni Online! 🙏',
        body: 'Good Morning! Aaj ki pehli bohni online order se karein? App on kar do!',
      },
      {
        id: 'shop-m-3',
        portal: 'shopkeeper',
        slot: 'morning',
        title: 'Orders Wait Kar Rahe Hain! ⚡',
        body: 'Dukaan khul gayi hai toh app bhi chalu kar lo, kahin bagal wali dukaan saare orders na le jaye!',
      },
      {
        id: 'shop-m-4',
        portal: 'shopkeeper',
        slot: 'morning',
        title: 'Aaj Full Sale Day! 📈',
        body: 'Bina udhaar, seedha UPI payment! Stock fresh rakho aur DukanGo app ON karke Rewari ko deliver karo.',
        isBonus: true,
      },
    ],
    evening: [
      {
        id: 'shop-e-1',
        portal: 'shopkeeper',
        slot: 'evening',
        title: 'Peak Order Time! 🔥',
        body: 'Shaam ka time hai, abhi log sabse zyada samaan mangwate hain! Thodi der aur active raho, badhiya sale hogi.',
      },
      {
        id: 'shop-e-2',
        portal: 'shopkeeper',
        slot: 'evening',
        title: 'Closing Check! 📋',
        body: 'Dukaan band karne ka time hone wala hai—pending orders check kar lo aur kal ke liye stock update rakhna!',
      },
      {
        id: 'shop-e-3',
        portal: 'shopkeeper',
        slot: 'evening',
        title: 'Aakhiri Ghante Ki Sale ☕',
        body: 'Aaj ki kamai badhiya rahi? Bas aakhiri ghante ke orders nipta lo, phir aaram se chai piyo.',
      },
      {
        id: 'shop-e-4',
        portal: 'shopkeeper',
        slot: 'evening',
        title: 'Shaam Ki Rush Shuru! 🛒',
        body: 'Ghar jaane se pehle log list bana rahe hain—apni dukaan Online rakho, extra orders miss mat karna!',
        isBonus: true,
      },
    ],
  },
  rider: {
    morning: [
      {
        id: 'rider-m-1',
        portal: 'rider',
        slot: 'morning',
        title: 'Good Morning Hero! 🦸',
        body: 'Good Morning Hero! Helmet saaf hai? DukanGo shuru ho gaya hai, Online aao aur din ki kamai start karo.',
      },
      {
        id: 'rider-m-2',
        portal: 'rider',
        slot: 'morning',
        title: 'Clear Road, Fast Trips! 🛵',
        body: 'Subah ka traffic kam hai, delivery tez hogi—aaj ke pehle orders aapka wait kar rahe hain!',
      },
      {
        id: 'rider-m-3',
        portal: 'rider',
        slot: 'morning',
        title: 'Chai Pi? Ride Ready? ☕',
        body: 'Na dhoop tez hai na jaam—subah jaldi Online aao aur sabse pehle din ka target poora karo!',
        isBonus: true,
      },
    ],
    evening: [
      {
        id: 'rider-e-1',
        portal: 'rider',
        slot: 'evening',
        title: 'Shaam Ka Rush Shuru! 🚀',
        body: 'Shaam ka rush shuru! Abhi orders lagatar aa rahe hain, online rehke pocket heavy kar lo.',
      },
      {
        id: 'rider-e-2',
        portal: 'rider',
        slot: 'evening',
        title: 'Last Round, Full Cash! 💪',
        body: 'Bas thoda time aur hai closing mein—aakhiri 2-3 orders maaro aur din badhiya khatam karo!',
      },
      {
        id: 'rider-e-3',
        portal: 'rider',
        slot: 'evening',
        title: 'Peak Earning Hour! 💸',
        body: 'Shaam ko sabse zyada orders nikalte hain—battery full aur app Online rakho, Rewari waiting hai!',
        isBonus: true,
      },
    ],
  },
};

export interface IstClockSnapshot {
  dateKey: string;      // YYYY-MM-DD in IST
  minutesIst: number;   // 0..1439
  dayOfYear: number;
  activeSlot: NotifySlot | null;
}

/**
 * Computes current date/time strictly in IST (Asia/Kolkata, UTC+5:30),
 * independent of the user's device timezone.
 */
export function getIstSnapshot(now: Date = new Date()): IstClockSnapshot {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(now.getTime() + istOffsetMs);
  const year = istDate.getUTCFullYear();
  const month = istDate.getUTCMonth();
  const day = istDate.getUTCDate();
  const hours = istDate.getUTCHours();
  const minutes = istDate.getUTCMinutes();
  const minutesIst = hours * 60 + minutes;

  const startOfYearUtc = Date.UTC(year, 0, 1);
  const todayUtc = Date.UTC(year, month, day);
  const dayOfYear = Math.floor((todayUtc - startOfYearUtc) / 86400000) + 1;

  const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  let activeSlot: NotifySlot | null = null;
  if (
    minutesIst >= NOTIFY_SLOT_SCHEDULE.morning.startMinutesIst &&
    minutesIst <= NOTIFY_SLOT_SCHEDULE.morning.endMinutesIst
  ) {
    activeSlot = 'morning';
  } else if (
    minutesIst >= NOTIFY_SLOT_SCHEDULE.evening.startMinutesIst &&
    minutesIst <= NOTIFY_SLOT_SCHEDULE.evening.endMinutesIst
  ) {
    activeSlot = 'evening';
  }

  return { dateKey, minutesIst, dayOfYear, activeSlot };
}

/**
 * Deterministically picks one message for the given day & slot so users
 * see a fresh funny message each day without repeating back-to-back.
 */
export function pickDailyFunnyMessage(
  portal: NotifyPortal,
  slot: NotifySlot,
  dayOfYear: number
): FunnyMessageItem {
  const list = FUNNY_NOTIFICATIONS[portal][slot];
  const offset = slot === 'evening' ? 1 : 0;
  const index = (Math.abs(dayOfYear) + offset) % list.length;
  return list[index];
}

/**
 * Extracts a clean capitalized first name from a profile or display name.
 * Returns empty string if no valid human name is present.
 */
export function extractFirstName(raw: string | null | undefined): string {
  const cleaned = String(raw ?? '')
    .replace(/[^a-zA-Z\u0900-\u097F\s.'-]/g, ' ')
    .trim();
  if (!cleaned) return '';
  const first = cleaned.split(/\s+/)[0] || '';
  if (first.length < 2) return '';
  return first.charAt(0).toUpperCase() + first.slice(1);
}

/**
 * Naturally weaves the user's real profile first name into a funny message
 * (both title and body). Falls back cleanly to the original copy if name is empty.
 */
export function personalizeFunnyMessage(
  msg: FunnyMessageItem,
  rawName: string | null | undefined
): FunnyMessageItem {
  const first = extractFirstName(rawName);
  if (!first) return msg;

  let title = msg.title;
  let body = msg.body;

  if (msg.portal === 'customer') {
    if (msg.slot === 'morning') {
      if (msg.id === 'cust-m-1') {
        title = `Good Morning ${first}! ☕`;
        body = `Oye ${first}, chai ban gayi ya doodh-bread ke liye abhi bhi soch rahe ho? DukanGo khul gaya hai, mangwa lo!`;
      } else if (msg.id === 'cust-m-2') {
        title = `${first}, Aaj No Tension Morning 😌`;
        body = `${first} ji, subah ka kaam bhaari lag raha hai? Aaj ghar ke samaan ki chinta chhodo, bas phone uthao aur order daalo.`;
      } else if (msg.id === 'cust-m-3') {
        title = `Uth Gaye ${first}? 🌅`;
        body = `Uth gaye ${first}? Aaj ki shopping list taiyar hai ya hum yaad dilayein? DukanGo din bhar aapki seva mein haazir hai.`;
      } else {
        title = `${first}, Chini Khatam Hone Se Pehle! 😉`;
        body = `${first}, mummy ne kuch mangwaya aur aap bhool gaye? Koi nahi, hum kisi ko nahi batayenge—chupke se DukanGo se order kar lo.`;
      }
    } else {
      if (msg.id === 'cust-e-1') {
        title = `${first}, Shaam Ho Gayi! 🌆`;
        body = `${first}, dukaan band hone se pehle dekh lo—raat ke liye kuch chahiye toh abhi mangwa lo!`;
      } else if (msg.id === 'cust-e-2') {
        title = `${first}, Aaj Ka Last Call! ⏰`;
        body = `${first} ji, aaj ka last call! Koi samaan bhool gaye ho toh abhi DukanGo pe order kar do, kal tak intezar mat karo.`;
      } else if (msg.id === 'cust-e-3') {
        title = `Thak Gaye ${first}? Aaram Karo 🛋️`;
        body = `${first}, office/kaam se ghar aake thak gaye? Bahar jaane ki zaroorat nahi, shaam ki zaroorat ka samaan seedha ghar pe.`;
      } else {
        title = `${first}, Mehmaan Aane Wale Hain? 😅`;
        body = `${first}, achanak mehmaan ya chai-snacks ki demand aa gayi? Dhoop-bheed chhodo, Rewari ki apni dukaanein bas ek tap door.`;
      }
    }
  } else if (msg.portal === 'shopkeeper') {
    if (msg.slot === 'morning') {
      if (msg.id === 'shop-m-1') {
        title = `Suprabhat ${first} Ji! Shutter Up 🏪`;
        body = `Suprabhat ${first} ji! Chai pi li? Chalo ab dukaan ka shutter aur DukanGo app dono 'Online' kar do, customer aa rahe hain.`;
      } else if (msg.id === 'shop-m-2') {
        title = `${first} Ji, Pehli Bohni Online! 🙏`;
        body = `Good Morning ${first} ji! Aaj ki pehli bohni online order se karein? App on kar do!`;
      } else if (msg.id === 'shop-m-3') {
        title = `${first} Ji, Orders Wait Kar Rahe Hain! ⚡`;
        body = `${first} ji, dukaan khul gayi hai toh app bhi chalu kar lo, kahin bagal wali dukaan saare orders na le jaye!`;
      } else {
        title = `${first} Ji, Aaj Full Sale Day! 📈`;
        body = `${first} ji, bina udhaar, seedha UPI payment! Stock fresh rakho aur DukanGo app ON karke Rewari ko deliver karo.`;
      }
    } else {
      if (msg.id === 'shop-e-1') {
        title = `${first} Ji, Peak Order Time! 🔥`;
        body = `${first} ji, shaam ka time hai, abhi log sabse zyada samaan mangwate hain! Thodi der aur active raho, badhiya sale hogi.`;
      } else if (msg.id === 'shop-e-2') {
        title = `${first} Ji, Closing Check! 📋`;
        body = `${first} ji, dukaan band karne ka time hone wala hai—pending orders check kar lo aur kal ke liye stock update rakhna!`;
      } else if (msg.id === 'shop-e-3') {
        title = `${first} Ji, Aakhiri Ghante Ki Sale ☕`;
        body = `${first} ji, aaj ki kamai badhiya rahi? Bas aakhiri ghante ke orders nipta lo, phir aaram se chai piyo.`;
      } else {
        title = `${first} Ji, Shaam Ki Rush Shuru! 🛒`;
        body = `${first} ji, ghar jaane se pehle log list bana rahe hain—apni dukaan Online rakho, extra orders miss mat karna!`;
      }
    }
  } else {
    if (msg.slot === 'morning') {
      if (msg.id === 'rider-m-1') {
        title = `Good Morning ${first} Hero! 🦸`;
        body = `Good Morning ${first}! Helmet saaf hai? DukanGo shuru ho gaya hai, Online aao aur din ki kamai start karo.`;
      } else if (msg.id === 'rider-m-2') {
        title = `${first}, Clear Road, Fast Trips! 🛵`;
        body = `${first}, subah ka traffic kam hai, delivery tez hogi—aaj ke pehle orders aapka wait kar rahe hain!`;
      } else {
        title = `${first}, Chai Pi? Ride Ready? ☕`;
        body = `${first}, na dhoop tez hai na jaam—subah jaldi Online aao aur sabse pehle din ka target poora karo!`;
      }
    } else {
      if (msg.id === 'rider-e-1') {
        title = `${first}, Shaam Ka Rush Shuru! 🚀`;
        body = `${first}, shaam ka rush shuru! Abhi orders lagatar aa rahe hain, online rehke pocket heavy kar lo.`;
      } else if (msg.id === 'rider-e-2') {
        title = `${first}, Last Round, Full Cash! 💪`;
        body = `${first}, bas thoda time aur hai closing mein—aakhiri 2-3 orders maaro aur din badhiya khatam karo!`;
      } else {
        title = `${first}, Peak Earning Hour! 💸`;
        body = `${first}, shaam ko sabse zyada orders nikalte hain—battery full aur app Online rakho, Rewari waiting hai!`;
      }
    }
  }

  return { ...msg, title, body };
}

export function buildFirebaseScheduleSummary(): string {
  const sections: string[] = [
    'DukanGo Daily Push Schedule (Timezone: Asia/Kolkata / IST)',
    'Anti-spam rule: Max 2 notifications/day (9:30 AM & 5:30 PM). Night silent (9:00 PM - 9:29 AM).',
    '',
  ];

  (['customer', 'shopkeeper', 'rider'] as NotifyPortal[]).forEach((portal) => {
    const meta = PORTAL_NOTIFY_META[portal];
    sections.push(`=== ${meta.label} (Topic: ${meta.topic} | App ID: ${meta.appId}) ===`);
    (['morning', 'evening'] as NotifySlot[]).forEach((slot) => {
      const sched = NOTIFY_SLOT_SCHEDULE[slot];
      sections.push(`[${sched.label} - ${sched.timeLabel}]`);
      FUNNY_NOTIFICATIONS[portal][slot].forEach((msg, i) => {
        sections.push(`  ${i + 1}. ${msg.title} — ${msg.body}${msg.isBonus ? ' (Extra)' : ''}`);
      });
    });
    sections.push('');
  });

  return sections.join('\n').trim();
}
