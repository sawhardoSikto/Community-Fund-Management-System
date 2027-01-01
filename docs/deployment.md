# সুপার অ্যাডমিন ও লগইন চালু করার ধাপ

[সুপার অ্যাডমিনের ড্যাশবোর্ড](previews/super-admin.webp) · [হিসাবরক্ষকের ড্যাশবোর্ড](previews/accountant.webp) · [মোবাইলে সদস্যের ড্যাশবোর্ড](previews/member-m.webp)

## ডেটাবেস ও অ্যাপ

১. ডেটাবেস ব্যাকআপ নিন। PostgreSQL-এ `DB_SYNCHRONIZE=false` হলে API ডেপ্লয়ের আগে সঠিক ডেটাবেসে [সুপার অ্যাডমিনের মাইগ্রেশন](../ushaan-api/scripts/add-super-admin.sql) ও [নির্বাচনের মাইগ্রেশন](../ushaan-api/scripts/add-elections.sql) চালান। প্রথমটি আগেই চালানো থাকলে শুধু দ্বিতীয়টি চালালেই হবে। এতে `election` ও `election_voter` টেবিল যোগ হয়। স্বয়ংক্রিয় সিঙ্ক চালু থাকলে TypeORM স্টার্টআপে স্কিমা আপডেট করে।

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

## কমিটি নির্বাচন

পরীক্ষামূলক তথ্য দিয়ে তোলা [প্রার্থী বাছাইয়ের ছবি](previews/election-editor.png) · [মোবাইলে ব্যালট](previews/election-ballot.png) · [পদভিত্তিক ফলাফল](previews/election-results.png)

১. সুপার অ্যাডমিন **নির্বাচন → নতুন নির্বাচন** থেকে নির্বাচনের নাম ও পদের নাম লিখবেন। প্রতিটি পদে অন্তত একজন সক্রিয়, অনুমোদিত সদস্য বেছে **খসড়া সংরক্ষণ করুন** চাপবেন। খসড়া দেখা, বদলানো বা মুছে ফেলার অনুমতি শুধু সুপার অ্যাডমিনের।

২. পদ ও প্রার্থীদের নাম মিলিয়ে **ভোট শুরু করুন** চাপুন। চাইলে বাংলাদেশ সময় অনুযায়ী শেষের সময় দিন। ভোট শুরুর সময় অনুমোদিত ও সক্রিয় সাধারণ সদস্য, সভাপতি, সাধারণ সম্পাদক এবং হিসাবরক্ষক ভোটার তালিকায় যুক্ত হবেন ও নোটিফিকেশন পাবেন। প্রার্থীরাও ভোট দিতে পারবেন। সুপার অ্যাডমিন ভোটার বা প্রার্থী হবেন না। এরপর ব্যালট ও ভোটার তালিকা স্থির থাকবে। পরে অনুমোদন পাওয়া সদস্য পরবর্তী নির্বাচনে অংশ নিতে পারবেন।

৩. সদস্যরা **নির্বাচন** থেকে প্রতি পদে একজন প্রার্থী বা **ভোটদানে বিরত** বেছে **ব্যালট যাচাই করুন** চাপবেন। চূড়ান্তভাবে জমা দেওয়ার আগে পছন্দ পরিবর্তন করা যায়। একবার জমা দিলে আর ভোট দেওয়া বা বদলানো যায় না।

৪. নির্ধারিত সময় পেরোলে বা সুপার অ্যাডমিন **ভোট শেষ করুন** চাপলে ফল প্রকাশ হবে। সময় না দিলে সুপার অ্যাডমিনকে ভোট শেষ করতে হবে। প্রতি পদে সর্বোচ্চ ভোট পাওয়া একজন বিজয়ী হন। সর্বোচ্চ ভোট সমান হলে বা কোনো প্রার্থী ভোট না পেলে একক বিজয়ী দেখানো হয় না। প্রয়োজনে ওই পদের জন্য নতুন নির্বাচন তৈরি করুন। ফলাফল কারও অ্যাকাউন্টের রোল বা অনুমতি বদলায় না।

### ভোটের গোপনীয়তা

অ্যাপ ভোটারের পরিচয়ের সঙ্গে শুধু ভোট জমা হয়েছে কি না রাখে। প্রার্থীর মোট ভোট আলাদাভাবে জমা হয়। ব্যক্তিগত ব্যালট, ভোট দেওয়ার সময় বা পছন্দের ইতিহাস রাখা হয় না। কার্যকলাপের লগে নির্বাচন পরিচালনার কাজ থাকে। ভোট চলাকালে সুপার অ্যাডমিনসহ সবাই শুধু মোট অংশগ্রহণ দেখতে পান।

ভোট জমা নেওয়ার সময় API একই অনুরোধে পরিচয় ও পছন্দ পায়। তাই সার্ভার ও ডেটাবেস পরিচালকদের ওপর আস্থা প্রয়োজন। HTTPS ব্যবহার করুন এবং প্রক্সি, সার্ভার বা পর্যবেক্ষণ ব্যবস্থায় ভোটের অনুরোধের বডি, টোকেন বা SQL প্যারামিটার লগ করা বন্ধ রাখুন। খুব কম ভোট পড়লে বা সবাই একই প্রার্থীকে ভোট দিলে প্রকাশিত ফল থেকে ব্যক্তির পছন্দ অনুমান করা যেতে পারে।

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
