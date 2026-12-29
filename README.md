# OSCP Arena — 532 Scenario Questions (OSCP+ 2026 Trainer)

Ek offline, browser-based practice game jo current **OSCP+ exam scope** ke practical tools, commands aur attack workflows ki knowledge layer train karti hai.
**532 practical scenario-based questions**, 10 exam-aligned domains, instant feedback, hands-on-focused Exam Sprint, campaign, mistake review, XP aur ranks.

> **Disclaimer:** Yeh unofficial practice trainer hai — OffSec ya OSCP se affiliated nahi hai. Isme koi real exam question nahi hai. OSCP+ ek 23h45m hands-on practical exam hai, isliye iske saath labs, boxes, Active Directory chains, proof handling aur report writing practice zaroor karo.

## Practical rebalance (latest update)

- **Reporting/exam essentials trimmed:** reporting 58 se **16 questions** (29 se 8 facts) — sirf essential 2026 structure, scaled scoring, proof rules, modified-exploit documentation aur report upload. Baaki practical domains me expand kiya gaya hai.
- **ADCS removed:** Active Directory Certificate Services / certificate template (ESC) questions completely hata diye gaye hain; AD bank me unki jagah practical **Kerbrute** aur **ms-DS-MachineAccountQuota** facts hain.
- **Naye practical facts:** total **21 naye hands-on facts** add hue — recon me `smbmap`/`ffuf -fs`/`feroxbuster`, web me command-injection `IFS` bypass/PHP session file LFI/Apache `.htaccess` upload/XSS cookie exfiltration, SQLi me `GROUP_CONCAT()`/UNION NULL padding/second-order SQLi, password me Hashcat 13100/18200/`zip2john`, Linux me `sudo vim` escape/`cap_dac_read_search`/writable systemd service/`/etc/cron.d`, Windows me DLL hijacking/`wesng`/`reg save`/`SeManageVolumePrivilege`.
- **Exam Sprint blueprint:** **92/100 questions practical domains** se, sirf **8/100 exam essentials/reporting** se — AD 26, Linux 12, Windows 12, web 11, recon 7, SQLi 7, password 6, pivoting 6, tooling 5, reporting 8.

## 2026 exam alignment (research summary)

- **Timing:** hands-on exam **23 hours 45 minutes**; uske baad **24-hour report window**, jo aapke *scheduled exam end time* se start hoti hai — early finish karne par bhi deadline scheduled end + 24h hi rehti hai.
- **Structure:** 3 standalone machines (20 raw points each = 60) + 1 Active Directory set of 3 machines (40 points: 10 / 10 / 20). AD set assumed-breach scenario hai jisme start mein username/password milta hai; pivoting required ho sakti hai. Total maximum **100 raw points**.
- **Scaled scoring:** **1 December 2026, 08:00 GMT** se start hone wale exams ke liye OffSec **equated scaled scoring** use karta hai — score **100–500** scale par, aur **400 passing score** hai. Koi fixed raw pass cutoff nahi hai; 400 ke liye kitne raw points chahiye, ye exam set ke hisaab se badalta hai aur publish nahi hota. Isliye raw 70% ko official pass mark mat samjho. Purana fixed 70 raw pass mark sirf 1 Dec 2026 se pehle wale exams ke liye tha.
- **Results:** submitted report hamesha grade hoti hai; equated scaled scoring ke saath results mein **up to 15 business days** lag sakte hain.
- **Reporting & proofs:** `local.txt` (initial access) aur `proof.txt` (root/Administrator-level access) ko interactive shell mein original location se `cat`/`type` karke padhna hoga; same screenshot mein target IP bhi dikhna chahiye (web shell valid nahi). Proof contents exam end se pehle Exam Control Panel mein submit karo. Report PDF `OSCP-OS-XXXXX-Exam-Report.pdf` ko passwordless `.7z` (max 200 MB, sirf PDF andar) mein `upload.offsec.com` par 24h ke andar upload karo aur MD5 verify karo. Har step, command aur output document karo.
- **Metasploit rule:** Auxiliary/Exploit/Post modules aur Meterpreter sirf **ek chosen target machine** par; `check` / failed attempt bhi target lock kar deta hai, aur Metasploit se pivoting allowed nahi. `msfvenom` aur `multi/handler` sab targets par allowed hain, lekin Meterpreter payload phir bhi one-target limit mein aata hai.
- **Prohibited:** SQLmap, SQLninja, db_autopwn, browser_autopwn jaise automatic exploitation tools; Nessus, Nexpose, OpenVAS, Canvas, Core Impact, SAINT jaise mass scanners; Metasploit Pro / Burp Pro jaise commercial tools; AI chatbots/LLMs exam ya reporting ke dauran. Exam ke baare mein online discuss karna ya dusron se hints/assistance lena bhi prohibited hai — Discord par existing information search karna allowed hai, lekin exam discuss karna ya help maangna banned hai. IP/ARP/DNS/NBNS/LLMNR spoofing-poisoning (including Responder poisoning) banned hai.
- **Allowed examples:** Nmap + NSE, Nikto, Burp Free, DirBuster; Responder tool allowed hai lekin poisoning/spoofing nahi; manual AD tooling jaise BloodHound Legacy/Community, SharpHound, PowerView, Rubeus, Mimikatz, Impacket, evil-winrm, CrackMapExec. PowerShell PSSession / PowerShell Core interactive shell ke roop mein allowed hai.
- **Out of current scope / excluded from this trainer:** **ADCS / Active Directory Certificate Services (certificate template / ESC attacks)**, buffer overflows / legacy stack BOF, cloud/AWS, client-side attacks, phishing/social engineering, aur spoofing/poisoning. Current PEN-200 syllabus ka koi bhi topic jo explicitly prohibited nahi hai, exam mein aa sakta hai — current official exam guide/FAQ zaroor verify karo.

## Kaise chalayein

```bash
cd oscp-arena
./run.sh
```

Phir browser mein kholo: **http://127.0.0.1:8090**

Doosra port chahiye to:

```bash
PORT=9000 ./run.sh
```

`run.sh` Python 3 ka built-in static server use karta hai. Koi installation, internet ya build step nahi chahiye. `index.html` ko directly double-click bhi kar sakte ho, lekin local server se `localStorage` aur audio zyada reliably chalte hain.

## Question bank

- **532 genuine practical scenario-based questions** — **266 curated facts × 2 alag scenario questions** (koi filler/placeholder nahi, koi plain "concept recall" question nahi).
  - **`-a` variant:** field situation diya hota hai — best term / tool / command / technique choose karo.
  - **`-b` variant:** alag follow-up scenario — best action / conclusion / takeaway choose karo (option mein term + action explanation dono hote hain).
- Har question mein **4 options** aur ek explanation hai; options same category ke facts se aate hain.
- Difficulty mix: **178 easy, 274 medium, 48 hard** (XP: 10 / 15 / 20).
- Bank IDs stable hain (`recon-01-a`, `web-17-b`, etc.); duplicate IDs, duplicate stems, duplicate options, category counts aur 532 total generator validate karta hai.

| # | Domain | Questions | Focus |
|---|--------|-----------|-------|
| 01 | Recon & Enumeration | 42 | Nmap, DNS, SMB/RPC, SNMP, SMTP, `smbmap`, `ffuf` filters, `feroxbuster` |
| 02 | Web Application Attacks | 74 | XSS, traversal, LFI/RFI, upload bypasses, command injection filters, cookie theft |
| 03 | SQL Injection | 42 | Manual SQLi, UNION/NULL padding, blind inference, `GROUP_CONCAT()`, second-order SQLi |
| 04 | Password Attacks & Hashes | 46 | Hashcat modes (1000/5600/1800/13100/18200), John helpers, spraying, credentials |
| 05 | Linux Privilege Escalation | 62 | Sudo/GTFOBins, SUID, capabilities, cron, systemd, credentials, NFS, containers, kernel |
| 06 | Windows Privilege Escalation | 62 | Token privileges, service abuse, DLL hijacking, creds, ACLs, LSASS, tasks, exploit suggester |
| 07 | Active Directory Attacks | 90 | AD enumeration (`Kerbrute`), Kerberos abuse, ACLs, delegation, RBCD/quota, lateral movement |
| 08 | Pivoting, Tunneling & Port Redirection | 36 | SSH forwarding, proxychains, socat, Chisel, sshuttle, Ligolo-ng, shells |
| 09 | Exploits, Tooling & Metasploit | 30 | Public exploit workflow, exploit modification, payloads, Metasploit exam rules |
| 10 | Exam Essentials & Reporting | 16 | 2026 structure, scaled scoring, proof rules, modified-exploit docs, 7z upload |

Question bank `js/questions.js` mein generated hai (`window.OSCP_CATEGORIES`, `window.OSCP_QUESTIONS`). Source facts `tools/facts/*.py` mein 266 facts hain; regenerate karne ke liye:

```bash
python3 tools/generate_questions.py
```

Generator category counts, 7-field fact schema, unique IDs/stems/terms/actions, 4 unique options, answer index, all-scenario type aur explanations validate karta hai.

## Game modes

| Mode | Questions | Time | Pass / benchmark rule | Feedback |
|------|-----------|------|-----------------------|----------|
| **Quick Play** | 20 random scenarios | No limit | — | Instant + explanation |
| **Exam Sprint** | 100 practice-weighted (unofficial blueprint) | 90:00 countdown | 80%+ practice benchmark (official pass/fail nahi) | Sirf submit ke baad; unanswered = wrong |
| **Campaign** | 10 stages, 16–90 Q each | No limit | 60%+ per stage | Instant; clear karne par next stage unlock |
| **Domain Drill** | 10 Q / 25 Q (jahan available) / all | No limit | — | Instant; hamesha available (locked stage bhi) |
| **Review Mistakes** | Wrong-answer queue | No limit | — | Instant; sahi answer queue se remove karta hai |

### Exam Sprint ke andar

- **100 questions Arena ke unofficial 2026 hands-on practice blueprint ke hisaab se weighted** hain: **8 exam essentials/reporting**, 26 AD, 12 Linux privesc, 12 Windows privesc, 11 web, 7 recon, 7 SQLi, 6 password, 6 pivoting, 5 tooling. Iska matlab **92/100 questions practical domains** se hain aur sirf 8 exam essentials/reporting se. Ye official published exam percentages nahi hain — actual exam ke domain weightings publish nahi hote; blueprint sirf 2026 exam focus ke hisaab se practice priority deta hai.
- 100-question palette se kisi bhi question par jump karo; question **mark for review** aur answer **clear** kar sakte ho.
- Last question par **Submit exam** — confirm modal unanswered count batata hai. Timer khatam hote hi exam auto-submit ho jata hai.
- Submit ke baad full result: raw score, **practice benchmark** status, domain breakdown, aur har missed/skipped question ka correct answer + explanation.
- **Important:** 90-minute Exam Sprint sirf ek knowledge check hai — ye actual 23h45m practical exam nahi hai aur official scaled score predict nahi karta. Official OSCP+ ab equated scaled scoring (100–500, 400 pass) use karta hai, isliye app raw 70% ko pass/fail nahi batata.

## XP, ranks aur progress

- Correct answer par XP: easy **+10**, medium **+15**, hard **+20**.
- Ranks: Recon Rookie → Port Whisperer → Shell Scout → PrivEsc Operator → Domain Striker → Path Finder → Red Team Ace → Arena Legend → Arena Myth.
- Har domain ki **Mastery** aur **Explored** count stage cards par dikhti hai; stage question counts dynamic hain (16–90).
- **Review Mistakes** queue mein har galat question aata hai; kisi bhi mode mein sahi answer karne par remove ho jata hai.
- Progress `localStorage` key **`oscpArena.v2`** mein save hota hai: XP, ranks, answers, wrong queue, stage best scores/clears, last 8 runs ki history, aur sound setting. v1 ki purani stale progress automatically ignore ho jati hai.
- **Reset** top bar se: confirm karne ke baad sab progress clear ho jata hai.

## Keyboard shortcuts

| Key | Action |
|-----|--------|
| `1`–`4` ya `A`–`D` | Option select karo |
| `Enter` | Next / Finish / Exam mein Next |
| `←` / `→` | Exam Sprint mein previous / next question |
| `M` | Exam mein question mark/unmark karo |
| `Esc` | Modal band karo; quiz mein exit confirm kholo |

## Project structure

```
oscp-arena/
├── index.html                  # Markup: home, quiz, result, modals
├── css/style.css               # Dark operator-console responsive theme
├── js/questions.js             # Generated 532 scenario-question bank (do not edit by hand)
├── js/app.js                   # Game engine: modes, timer, blueprint, storage, audio
├── tools/generate_questions.py # Validator + question bank generator
├── tools/facts/                # 10 fact modules, 266 facts total
├── run.sh                      # Local static server launcher
└── README.md
```

## Notes

- Sound effects Web Audio se generate hote hain (koi audio file nahi); top bar se mute/unmute kar sakte ho.
- Koi tracking, analytics, network request ya account nahi hai. Sab kuch local browser mein chalta hai.
- Game ko fullscreen/mobile par bhi khel sakte ho; layout responsive hai.
- Ye knowledge trainer hands-on OSCP+ exam ka replacement nahi hai — iske saath labs, enumeration/privesc/AD practice, proof screenshots aur reporting practice continue rakho.
- Rules samay ke saath change ho sakte hain; exam dene se pehle official OffSec exam guide aur FAQ current version zaroor padho.

## Verification checklist (developer)

```bash
node --check js/app.js
node --check js/questions.js
python3 tools/generate_questions.py
```
