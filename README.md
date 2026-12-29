# OSCP Arena — 532 Scenario Questions (OSCP+ 2026 Trainer)

![Uploading 2026-12-29_21-56.png…]()


An offline, browser-based practice game designed to train the knowledge layer behind practical tools, commands, and attack workflows in the current OSCP+ exam scope. It features **532 practical scenario-based questions** across 10 exam-aligned domains, with instant feedback, a hands-on-focused Exam Sprint, Campaign mode, mistake review, XP, and ranks.

> **Disclaimer:** This is an **unofficial** practice trainer and is not affiliated with OffSec or OSCP. It contains no real exam questions. OSCP+ is a 23h45m hands-on practical exam — be sure to pair this trainer with live labs, standalone boxes, Active Directory chains, proof screenshots, and report-writing practice.

## Live Demo

`https://anshu19981.github.io/OSCP-arena/`

## 2026 OSCP+ Scope & Updates

- **Practical focus:** Trimmed out-of-scope and low-value trivia (legacy buffer overflows, ADCS/ESC, DC-breaking CVEs like ZeroLogon/PrintNightmare, coercion/relaying like PetitPotam, RBCD/MAQ, Golden/Silver Ticket persistence, basic Burp definitions, and redundant SQLi helpers).
- **Hands-on additions:** Expanded coverage using real OSCP+ workflows — `nmap -Pn`, `ffuf` vhost & parameter fuzzing, anonymous FTP (binary mode), `onesixtyone`, Jenkins Script Console & `credentials.xml` loot, exposed `.git` (`git-dumper`), PHP filter chains, WebDAV upload, CMS admin editor RCE, SSTI, IDOR, Tomcat Manager WAR upload, MSSQL linked servers & `IMPERSONATE`, PostgreSQL `COPY FROM PROGRAM`, SQLite `sqlite_master`, MySQL `secure_file_priv`, `CeWL`, `office2john`, bcrypt (`-m 3200`), TTY stabilization, file transfers, `GodPotato`, AMSI bypass, `IEX` cradles, `diskshadow` + `robocopy /b`, `bloodhound-python`, `faketime`, `LDAP description` passwords, Targeted Kerberoasting, Shadow Credentials, GPO abuse, `smbexec.py`, `xfreerdp /pth:`, Ligolo-ng double pivoting, `plink.exe`, and MinGW cross-compilation.
- **Exam Essentials:** Covers the 2026 exam structure, equated scaled scoring, proof rules, AI chatbot ban, 24-revert limit, removal of lab bonus points, Metasploit `check` single-target lock-in, modified-exploit documentation, and `.7z` report upload requirements.

## 2026 Exam Alignment Summary

- **Timing:** 23 hours 45 minutes for the hands-on exam, followed by a 24-hour report window starting at your scheduled exam end time (finishing early does not shift the deadline).
- **Structure:** 3 standalone machines (20 raw points each = 60) + 1 Active Directory set of 3 machines (40 raw points: 10 / 10 / 20). The AD set is an assumed-breach scenario starting with valid domain credentials; pivoting may be required. Total maximum: **100 raw points**.
- **Scaled scoring:** For exams starting on or after **December 1, 2026 at 08:00 GMT**, OffSec uses equated scaled scoring on a **100–500** scale, with **400 as the passing score**. There is no fixed published raw pass cutoff; the old fixed 70 raw cutoff applied only before that date.
- **Results:** Submitted reports are graded, and results under scaled scoring can take up to 15 business days.
- **Proofs & reporting:** `local.txt` (initial access) and `proof.txt` (root/Administrator-level access) must be read with `cat`/`type` from their original locations inside an **interactive shell**, with the target IP visible in the same screenshot (web shells are invalid). Submit proof contents in the Exam Control Panel before time ends. Archive the PDF `OSCP-OS-XXXXX-Exam-Report.pdf` into a non-password-protected `.7z` file (max 200 MB, PDF only inside) and upload it to `upload.offsec.com` within 24 hours, verifying the MD5 hash.
- **Metasploit rule:** Auxiliary/Exploit/Post modules and the Meterpreter payload are limited to **one** chosen target machine (`check` or a failed attempt still locks that target), and Metasploit cannot be used for pivoting. `msfvenom` and `multi/handler` are allowed on all targets, though a Meterpreter payload still counts under the one-target rule.
- **Prohibited:** Automatic exploitation tools (`sqlmap`, `SQLninja`, `db_autopwn`, `browser_autopwn`), mass vulnerability scanners (`Nessus`, `Nexpose`, `OpenVAS`, `Canvas`, `Core Impact`, `SAINT`), commercial tools (`Metasploit Pro`, `Burp Pro`), AI chatbots/LLMs during both the exam and reporting phase, asking for hints/help online, and IP/ARP/DNS/NBNS/LLMNR spoofing or poisoning (including Responder poisoning).
- **Allowed examples:** Nmap (+ NSE), Nikto, Burp Free, DirBuster, `gobuster`/`ffuf`/`feroxbuster`, BloodHound Legacy/Community, SharpHound, PowerView, Rubeus, Mimikatz, Impacket, `evil-winrm`, NetExec/CrackMapExec, PowerShell Core/PSSession, and Responder **without** poisoning/spoofing.
- **Out of scope / excluded from this trainer:** ADCS (ESC templates), legacy buffer overflows, cloud/AWS, client-side/phishing attacks, and prohibited spoofing/poisoning. Always verify the latest official OffSec Exam Guide and FAQ before exam day.

## How to Run

```bash
cd oscp-arena
./run.sh
```

Then open `http://127.0.0.1:8090` in your browser. To use a different port:

```bash
PORT=9000 ./run.sh
```

`run.sh` uses Python 3's built-in static HTTP server — no installation, internet access, or build step required. You can also open `index.html` directly, though a local server makes `localStorage` and Web Audio more reliable.

## Question Bank

- **532 scenario-based questions** — **266 curated facts × 2 distinct scenario variants** (no filler or plain recall trivia):
  - `-a` variant: given a field situation, choose the best term, tool, command, or technique.
  - `-b` variant: given a follow-up situation, choose the best action, conclusion, or takeaway.
- Each question includes 4 unique options (drawn from the same category) and an explanation.
- **Difficulty mix:** 196 easy, 294 medium, 42 hard (XP: 10 / 15 / 20).
- Stable IDs (`recon-02-a`, `web-15-b`, etc.); the generator validates unique IDs, stems, options, category counts, and the 532 total.

| # | Domain | Questions | Focus |
|---|--------|-----------|-------|
| 01 | Recon & Enumeration | 48 | Nmap (`-Pn`, `-sV`, `-p-`, `-sU`), DNS, SMB/RPC, SNMP (`onesixtyone`), SMTP, FTP, `ffuf` vhost/filters, `feroxbuster` |
| 02 | Web Application Attacks | 74 | LFI/RFI, PHP filter chains, log poisoning, file upload bypasses, WebDAV, command injection, SSTI, IDOR, `.git`, Tomcat, Jenkins, CMS RCE |
| 03 | SQL Injection | 32 | Auth bypass, UNION, blind SQLi, `information_schema`, SQLite, `LOAD_FILE`/`INTO OUTFILE`, `secure_file_priv`, PostgreSQL `COPY`, MSSQL `xp_cmdshell`/`IMPERSONATE`/linked servers, `sqlmap` ban |
| 04 | Password Attacks & Hashes | 52 | Hydra, `CeWL`, Hashcat modes (`1000`/`5600`/`1800`/`3200`/`13100`/`18200`), John helpers (`ssh2john`/`zip2john`/`office2john`/`keepass2john`), spraying, NetExec `--local-auth`, Responder rule |
| 05 | Linux Privilege Escalation | 68 | TTY stabilization, file transfers, `sudo`/GTFOBins, `PYTHONPATH`, SUID, capabilities, cron, systemd, creds, NFS, containers, Looney Tunables, kernel paths |
| 06 | Windows Privilege Escalation | 74 | Token privileges (`GodPotato`/`PrintSpoofer`/`diskshadow`), services, DLL hijacking, `AlwaysInstallElevated`, `Winlogon`, LSASS, AMSI bypass, `IEX` cradles, file transfers, `wesng` |
| 07 | Active Directory Attacks | 90 | `bloodhound-python`, LDAP descriptions, Kerberoasting, Targeted Kerberoasting, AS-REP, ACL abuse, Shadow Credentials, GPO abuse, delegation, `faketime`, `smbexec`/`wmiexec`/`psexec`, `xfreerdp /pth:` |
| 08 | Pivoting, Tunneling & Port Redirection | 42 | Localhost port discovery, SSH forwarding, `proxychains`, `socat`, Chisel, `sshuttle`, Ligolo-ng (+ double pivot), `plink.exe`, shell direction |
| 09 | Exploits, Tooling & Metasploit | 30 | `searchsploit`, exploit modification, MinGW cross-compilation, `msfvenom`, `multi/handler`, Meterpreter, Metasploit `check` & single-target rules |
| 10 | Exam Essentials & Reporting | 22 | 2026 structure, scaled scoring, no bonus points, 24 reverts, AI chatbot ban, proof rules, modified-exploit docs, `.7z` upload |

To regenerate `js/questions.js` after editing `tools/facts/*.py`:

```bash
python3 tools/generate_questions.py
```

## Game Modes

| Mode | Questions | Time | Pass / Benchmark | Feedback |
|------|-----------|------|------------------|----------|
| Quick Play | 20 random scenarios | No limit | — | Instant + explanation |
| Exam Sprint | 100 practice-weighted | 90:00 countdown | 80%+ practice benchmark (unofficial) | After submit; unanswered = wrong |
| Campaign | 10 stages, 22–90 Q each | No limit | 60%+ per stage | Instant; unlocks next stage |
| Domain Drill | 10 Q / 25 Q / all | No limit | — | Instant; always unlocked |
| Review Mistakes | Wrong-answer queue | No limit | — | Instant; correct answer clears it |

> **Note:** The 90-minute Exam Sprint is an unofficial knowledge check — not the 23h45m practical exam and not a prediction of your official scaled score.

## XP, Ranks & Progress

- **XP per correct answer:** easy `+10`, medium `+15`, hard `+20`.
- **Ranks:** Recon Rookie → Port Whisperer → Shell Scout → PrivEsc Operator → Domain Striker → Path Finder → Red Team Ace → Arena Legend → Arena Myth.
- Mastery and explored counts appear dynamically on each stage card.
- All progress is saved locally in browser `localStorage` under `oscpArena.v2` (XP, ranks, answers, mistake queue, stage bests, last 8 runs, and audio toggle). Use Reset in the top bar to clear progress.

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `1–4` or `A–D` | Select an option |
| `Enter` | Next / Finish / Exam Next |
| `←` / `→` | Previous / Next question in Exam Sprint |
| `M` | Mark / unmark question for review in Exam Sprint |
| `Esc` | Close modal or open exit confirmation |

## Project Structure

```text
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

- Sound effects are generated with Web Audio (no external audio files) and can be muted from the top bar.
- No tracking, analytics, external network requests, or accounts — everything runs locally in your browser.
- Always double-check the latest official OffSec Exam Guide and FAQ before your exam date.

## Developer Verification

```bash
node --check js/app.js
node --check js/questions.js
python3 tools/generate_questions.py
```
