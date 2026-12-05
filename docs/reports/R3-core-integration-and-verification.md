# R3 — Tích hợp Core v1.0.1 và xác minh runtime

**Ngày:** 2026-12-05 (Asia/Ho_Chi_Minh)  
**Baseline:** `ed9d587ec27d009e5a4f1b9b2a8ad0a431bc22b4`  
**Core pin:** `v1.0.1` / `04f252cb1ec5cb608ed97727de6ff2779c63c168`  
**Ứng viên Skill Core:** `7363e23104e549bf974fea9cd5e779a92682761a` (nội dung khớp pin)  
**Verdict:** **GO** cho R4 Real Project Pilot (chờ review)

---

## 1. Thay đổi triển khai

### R3.1 — Pin Core

- `PSS_RELEASE` → `v1.0.1`
- `PSS_COMMIT` → commit bất biến `04f252cb…` (không theo `main` động)
- Inventory 3 tệp + SHA-256 khớp [handoff Core closure](https://github.com/anmeo2204/project-skills-system/blob/main/docs/reports/R-release-v1.0.1-closure.md)
- Known revisions: `v1.0.1`, `v1.0.0` (2 tệp), `pilot-18aaeed`
- Không theo dõi “latest” tự động
- `PLUGIN_VERSION` / `package.json` → `1.0.1`

### R3.2 — Global Update an toàn (2 → 3 tệp)

- `inspectTree` cho status dùng tập path hợp (pin ∪ known); **không** coi thiếu tệp pin là conflict khi cây khớp đúng known revision ít tệp hơn
- Staging/materialize vẫn yêu cầu đủ tệp pin
- Xác minh disposable HOME: missing→Install; exact v1.0.0→Update Available→Update OK + backup; custom refuse; Install/Update lặp idempotent
- **Không** cập nhật Global production trong R3 (vẫn hash `v1.0.0`)

### R3.3 — Verify Project Skills

- Action mới `verify-project-skills` cạnh Manage
- Một Agent Session mới / lần bấm; prompt read-only (`prompts/verify-project-skills.md`)
- Phân biệt PASS/PARTIAL/FAIL/UNVERIFIED/NOT APPLICABLE; zero Skills ≠ discovery FAIL; đọc file tường minh ≠ native discovery/selection
- Không engine xác minh riêng; reuse `launchProjectSession`

### R3.4 — UI

Giữ bố cục M3: Project → Provider → Manage → Verify Project Skills → Global contextual → footer. Cảnh báo khi Global missing/unavailable. Phân biệt rõ Global static Verify vs Project Agent Runtime verification.

---

## 2. Xác minh pin phát hành

| Tệp | SHA-256 pin | Khớp archive `v1.0.1` |
| --- | --- | --- |
| `SKILL.md` | `ec2259018ee26c8f73d1d47dbf6acd0b23eb0659e060dc4f62b56063c06296c9` | **PASS** |
| `references/capability-assessment.md` | `48436ab7a4a6c7ba1f60a308e9b37b092a665550675560f821452637844b586a` | **PASS** |
| `references/discovery-review.md` | `11e80c5a614187014efa128e02e3823572df60bc69f68877a686b0744a92fba9` | **PASS** |

---

## 3. An toàn migration

| Kiểm tra | Kết quả |
| --- | --- |
| Missing → Install | **PASS** (disposable HOME) |
| Exact v1.0.0 → updateEligible | **PASS** |
| Update → matches v1.0.1 + backup | **PASS** |
| Custom refuse | **PASS** |
| Symlink / unexpected (suite cũ) | **PASS** |
| Backup/rollback (suite cũ) | **PASS** |
| TOCTOU staging edit (suite cũ) | **PASS** |
| Concurrent lock | **PASS** |
| Idempotent Install/Update | **PASS** |
| Global production | **Không đổi** |

---

## 4. UI / hành vi Project

| Kiểm tra | Kết quả |
| --- | --- |
| Manage → 1 session + prompt manage | **PASS** (unit + smoke Codex) |
| Verify Project Skills → 1 session + prompt verify | **PASS** (unit + smoke Codex) |
| Project files sau smoke | **Không đổi** |
| Cleanup project/workspace tạm | **PASS** |

---

## 5. Hồi quy

```text
npm run typecheck  → pass
npm test           → 23/23 pass
```

Phủ: pin 3 tệp + known v1.0.0/pilot, migration 2→3, custom/symlink/backup/TOCTOU/lock, prompt verify, một session / action.

---

## 6. Bằng chứng runtime & cleanup

- Disposable HOME Global: tạo/xóa dưới `/tmp` (không đụng `~/.agents` production).
- Disposable project `/tmp/r3-pss-verify-*`: tạo session Manage + Verify, archive agent, `project delete`, xóa thư mục.
- Global production vẫn 2 tệp `v1.0.0`.

---

## 7. Giới hạn còn lại

- Chưa cập nhật Global production lên `v1.0.1` (cần phê duyệt riêng).
- Chưa chạy Real Project Pilot (R4).
- Native discovery đầy đủ trên mọi provider vẫn theo giới hạn Core L1 / R2.3.
- Mobile layout không nằm trong phạm vi R3.
- Không publish release plugin trong R3.

---

## 8. Khuyến nghị

**GO** cho **R4 Real Project Pilot**.

Điều kiện gợi ý trước pilot thật: reload plugin trên daemon chính sau merge; cân nhắc duyệt Global Update production khi sẵn sàng (ngoài R3).

Dừng sau R3 — chờ review.
