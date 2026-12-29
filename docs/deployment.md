# সুপার অ্যাডমিন ও লগইন চালু করার ধাপ

[সুপার অ্যাডমিনের ড্যাশবোর্ড](previews/super-admin.webp) · [হিসাবরক্ষকের ড্যাশবোর্ড](previews/accountant.webp) · [মোবাইলে সদস্যের ড্যাশবোর্ড](previews/member-m.webp)

## ডেটাবেস ও অ্যাপ

১. ডেটাবেস ব্যাকআপ নিন। PostgreSQL-এ `DB_SYNCHRONIZE=false` হলে আগে [মাইগ্রেশনটি](../ushaan-api/scripts/add-super-admin.sql) সঠিক ডেটাবেসে চালান। এতে `super_admin` রোল, `isSuspended` ও `sessionVersion` কলাম এবং `audit_entry` টেবিল যোগ হয়। স্বয়ংক্রিয় সিঙ্ক চালু থাকলে TypeORM স্টার্টআপে স্কিমা আপডেট করে।

২. নতুন API ডেপ্লয় করে পুরোনো API ইনস্ট্যান্সগুলো বন্ধ হয়েছে কি না দেখুন। আগের সংস্করণে হিসাবরক্ষক ও সভাপতির রিসেটের অনুমতি ছিল। নতুন API-তে `GET /health` টোকেন ছাড়া ডেটাবেসে `SELECT 1` চালায়। সফল হলে HTTP 200 ও `{"status":"ok"}`, ডেটাবেস কুয়েরি ব্যর্থ হলে HTTP 503 আসে।

৩. ফ্রন্টএন্ড বিল্ড করার সময় `NEXT_PUBLIC_API_URL`-এ ওই API-এর বেস URL দিন এবং ফ্রন্টএন্ড ডেপ্লয় করুন।

## Alada Super Admin account

Super Admin-er jonno emon ekta email use koro jeta diye ei app-e registration kora hoyni. Age backend ar frontend deploy koro. Tarpor nicher duita poddhotir moddhe ekta use koro.

**Neon SQL Editor diye setup**

1. Project-er root theke command-ta chalao. `new-admin@example.com` er jaygay notun email dao.

   ```sh
   cd ushaan-api
   node scripts/super-admin.cjs new-admin@example.com --sql
   ```

2. Output-er `BEGIN` theke `COMMIT` porjonto copy kore Neon-er production branch ar sothik database-er SQL Editor-e eksathe Run koro. Query proyojone `pgcrypto` extension enable kore.
3. `INSERT` result tab-e `login_password` ekbar dekhabe. Password manager-e save koro. Result ba screenshot share koro na. Email age theke thakle ba ekjon Super Admin thakle query kono account change korbe na, password-o dekhabe na.
4. App-er normal login page-e notun email ar password dao. Nijer dashboard-e **Settings → Danger Zone** dekhlei access confirm hobe. Reset korar dorkar nei.

**Server-er private terminal diye setup**

Production database-er configuration thakle `ushaan-api` folder theke `npm run super-admin -- new-admin@example.com` chalao. Terminal-e dekhano password save koro. Public registration ba phone/NID diye password reset Super Admin-er jonno use kora jabe na.

**Member ar Super Admin-er parthokko**

Member-er ager payment, chanda, bokeya ar share eki account-e thake. Super Admin-er nijer kono share ba bill hoy na. Member list, monthly sheet, salary, fine, payment dropdown ar reminder theke ei account bad thake. Notice-e author hisebe System Admin dekhabe. Super Admin-er private audit log-e ashol actor ID ar role thake.

## নিয়মিত পিং

GitHub-এ রিপোজিটরির **Settings → Secrets and variables → Actions → Variables** থেকে `USHAAN_API_URL` নামে repository variable তৈরি করুন। মান হিসেবে ডেপ্লয় করা API-এর HTTPS বেস URL দিন। শেষে `/health` যোগ করবেন না। এই URL-এ টোকেন বা পাসওয়ার্ড রাখবেন না।

[Keep API warm](../.github/workflows/keep-api-warm.yml) ডিফল্ট ব্রাঞ্চে থাকলে এবং GitHub Actions চালু থাকলে সময়সূচি অনুযায়ী প্রতি ১০ মিনিটে পিং পাঠাবে। ভেরিয়েবল অনুপস্থিত থাকলে নির্ধারিত রান বাদ যাবে। **Actions → Keep API warm → Run workflow** থেকে একবার পরীক্ষা করা যায়। ব্রাউজার বন্ধ থাকলেও সময়সূচিটি কাজ করে। নির্ধারিত রান দেরি হতে পারে এবং হোস্ট বা ডেটাবেস এর মধ্যেই স্লিপে যেতে পারে। ব্যবহারের সময় ও খরচ নজরে রাখুন।

লগইন পাতা খুললেও একটি হেলথ চেক হয়। নেটওয়ার্ক সমস্যা, টাইমআউট বা HTTP 502, 503, 504 পেলে লগইন একবার আবার চেষ্টা করে। ভুল পরিচয়পত্র বা অনুমোদনের অপেক্ষায় থাকা অ্যাকাউন্টে স্বয়ংক্রিয়ভাবে দ্বিতীয় চেষ্টা হয় না।

## পরিচালনা

- **সদস্য** থেকে আবেদন অনুমোদন, রোল ও মাসিক চাঁদা পরিবর্তন এবং অ্যাকাউন্ট পরিচালনা করা যায়। শুধু লগইন বন্ধ করতে চাইলে সুপার অ্যাডমিনের **লগইন বন্ধ করুন** ব্যবহার করুন। এতে আর্থিক রেকর্ড ও চাঁদার হিসাব বজায় থাকে। অ্যাকাউন্ট মুছলে সংশ্লিষ্ট রেকর্ডও মুছে যেতে পারে।
- **প্রজেক্ট** মেনুতে হিসাবরক্ষক ও সুপার অ্যাডমিন প্রজেক্ট তৈরি, সম্পাদনা, লেনদেন যোগ, স্ট্যাটাস পরিবর্তন ও ডিলিট করতে পারেন। সদস্য, সভাপতি ও সাধারণ সম্পাদক ড্যাশবোর্ডের বাটন থেকে প্রজেক্ট ও বকেয়া দেখেন।
- **ম্যানুয়াল** থেকে হিসাবরক্ষক নিজের পেমেন্ট জমা করতে নামের পাশে **(আমি)** দেখবেন। শিট তৈরি ও আপডেটের সুবিধা **মাসিক শিট** পাতায় আছে।
- **সেটিংস → Danger Zone**-এর ছয়টি রিসেট শুধু সুপার অ্যাডমিনের জন্য। অ্যাপে নিশ্চিত করতে `RESET` লিখতে হয়। বর্তমান ডেটাবেসের পুরো তহবিলের ওপর এই কাজের প্রভাব পড়ে।
- **কার্যকলাপ** ট্যাবে সর্বশেষ ১০০টি সফল প্রশাসনিক পরিবর্তন দেখা যায়। এতে কাজের ধরন, ব্যবহারকারীর আইডি, রোল, প্রযোজ্য ক্ষেত্রে রেকর্ড আইডি ও সময় থাকে। রিকোয়েস্ট বডি, টোকেন বা পাসওয়ার্ড রাখা হয় না। ইতিহাস সেভে ত্রুটি হলে সার্ভার লগে তা লেখা হয়। ইতিমধ্যে সফল লেনদেন তখনও সফল হিসেবে দেখানো হয়।

বর্তমান সংস্করণ একটি তহবিলের জন্য। একাধিক প্রতিষ্ঠানের SaaS চালুর আগে প্রতিটি প্রতিষ্ঠানের সদস্যপদ, আর্থিক রেকর্ড, ফাইল, ইতিহাস ও রিসেটের পরিধি আলাদা করতে হবে। একই ডেটাবেসে একাধিক প্রতিষ্ঠানের তথ্য এই সংস্করণে পৃথক থাকে না।
