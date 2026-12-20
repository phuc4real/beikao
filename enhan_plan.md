# Kế Hoạch Nâng Cấp Toàn Diện — Beikao (`enhan_plan.md`)

Tài liệu tổng hợp toàn bộ hạng mục cần cải thiện để đưa **Beikao** từ bản playable beta lên chuẩn phát hành game bài web/indie hoàn chỉnh, chia theo 4 trụ cột: **Art & 3D/HUD**, **Audio**, **Gameplay & QoL**, và **Multiplayer & Vận hành**.

---

## Tổng quan điểm hiện tại & Mục tiêu

| Trụ cột | Hiện tại | Mục tiêu | Điểm nghẽn chính |
| :--- | :---: | :---: | :--- |
| **Art & 3D / HUD** | 6.0 / 10 | 8.5+ / 10 | HUD đè trực tiếp lên 3 lá bài 3D trên tay; tay cầm tuxedo bị cắt khỏi khung hình; nameplate đối thủ đối diện bị khuất mép trên; model nhân vật 3D còn thô (hình hộp). |
| **Hoạt ảnh (Animation & Juice)** | 6.5 / 10 | 8.8+ / 10 | Toàn dùng `lerp` đều thiếu độ nảy spring/overshoot; xào bài mới chỉ tách 2 khối; bài/phỉnh biến mất đột ngột lúc qua ván mới; thiếu 3D reveal sheen, wrist recoil, và stagger kết quả. |
| **Game Menu & Sảnh chính** | 5.5 / 10 | 8.5+ / 10 | Hiện mới giống web form đăng nhập đặt giữa nền tĩnh; chưa có nền 3D/hoạt cảnh sống, chưa có cài đặt chế độ khi tạo phòng, thiếu Tủ giao diện / Luật chơi / Hồ sơ thành tích / Chơi nhanh. |
| **Audio** | 0.0 / 10 | 8.0+ / 10 | Chưa có bất kỳ SFX hay BGM nào (game hoàn toàn câm ngoài video nạp chip). |
| **Gameplay & QoL** | 7.5 / 10 | 8.5+ / 10 | Thiếu Bot AI để chơi thử 1 mình; thiếu Rebet / Tự động sẵn sàng; hết chip giữa chừng phải rời phòng; chưa có phím tắt & cảm giác "nặn bài" sâu hơn. |
| **Multiplayer & Kỹ thuật** | 8.5 / 10 | 9.5 / 10 | Thiếu WebSocket ping/pong heartbeat & hiển thị độ trễ; thiếu quyền Kick / Nhường Cái thủ công / Phòng khóa PIN. |

### Tham chiếu thiết kế (Benchmark học hỏi từ game cùng dòng)

| Game tham chiếu | Điểm mạnh cốt lõi | Áp dụng vào Beikao |
| :--- | :--- | :--- |
| **The Poker Saint (《我要验牌》)** | Không khí *Thần Bài* hài–căng thẳng, hành động đập bàn, chủ đề ván ngẫu nhiên | Nút **"Đập bàn!"** + Quick Callout điện ảnh; chế độ phụ **Tiệc Thần Bài** (random modifier công bằng) |
| **Liar's Bar** | Camera động theo diễn biến, ngôn ngữ cơ thể 3D, diegetic UI tối giản | Camera lia nhẹ + spotlight người thắng; hoạt ảnh cúi/ngả/thắng/thua trên `Seat3D`; bỏ HUD đè bài |
| **Balatro** | Pitch-escalation, hover đàn hồi, cảm giác tương tác cực "juicy" | Lật lá 1→2→3 tăng cao độ dần; hover đẩy nhẹ 2 lá cạnh + nghiêng 3D theo chuột; rolling chip counter |
| **Buckshot Roulette** | Trọng lượng âm thanh, khoảng lặng trước cao trào, sub-bass | Foley đa lớp (giấy/phỉnh/gỗ), khoảng lặng + cú sub-bass & brass khi nổ Cào 9 / Ba Tiên / ăn hũ |
| **Inscryption / Card Shark** | Sân khấu ánh sáng ấm & thao tác nặn bài có trọng lực | Bụi vàng + spotlight ấm từ cửa sổ Art Deco; kéo lật kéo nhẹ bài về mắt rồi bật "tách!" dứt khoát |

---

## P0 — Ưu tiên cao nhất (Sửa lỗi lộ rõ & Tạo cảm giác game thật)

### P0.1 — Giải quyết triệt để lỗi HUD đè 3 lá bài 3D & căn lại khung hình POV
**Hiện trạng (xác nhận từ ảnh chụp thực tế):**
* Thanh `"👆 Nhấp hoặc kéo từng lá trên tay 3D để lật (0/3) [Lật tất cả]"`, nút `"👁 Chuyển sang xem"` và dải emoji `ReactionBar` nằm chồng trực tiếp lên mặt 3 lá bài ở giữa cạnh dưới.
* `PlayerHand3D` đặt quá thấp & gần (`yOff = -0.18`, `zDist = -1.55`, `scale = 0.78`) khiến nửa dưới lá bài và toàn bộ tay áo tuxedo trắng bị cắt khỏi mép dưới viewport.
* Camera mặc định (`DEFAULT_CAM_POS = [0, 1.72, 2.94]`, `DEFAULT_CAM_TARGET = [0, 0.16, -0.32]`) hơi cúi thấp → nameplate (`<Html position={[0, 1.18, 0]}>`) của đối thủ đối diện và cửa sổ Art Deco phía sau bị đẩy khuất mép trên màn hình.

**Hạng mục triển khai:**
1. **Tách vùng HUD khỏi vùng tay bài 3D** ([GameTable.tsx](file:///d:/repository/personal/beikao/src/components/GameTable.tsx), [MyHandBar.tsx](file:///d:/repository/personal/beikao/src/components/table/MyHandBar.tsx), [Reactions.tsx](file:///d:/repository/personal/beikao/src/components/Reactions.tsx)):
   * Khi `use3d && dealing` (đang cầm bài trên tay 3D): đưa thanh trạng thái lật bài + `TimerRing` + nút **"Lật tất cả"** lên **dải top-center** (ngay dưới header HUD, phía trên mặt bàn) hoặc neo gọn bên phải/trên tay bài, **không đặt ở bottom-center đè lên bài**.
   * Thu gọn `ReactionBar` thành nút trigger `😊` mở popover nhỏ cạnh cụm nút góc phải dưới (hoặc nằm gọn cạnh phải khung chat) để vùng đáy trung tâm hoàn toàn thông thoáng cho 3 lá bài 3D.
   * Chuyển nút **"👁 Chuyển sang xem"** / **"🎮 Tham gia chơi"** lên góc trên hoặc trong cụm Lobby/Reveal controls (không hiển thị chồng vào bài trong pha `DEALING`).
2. **Căn lại tỉ lệ, vị trí & vật lý đàn hồi `PlayerHand3D`** ([PlayerHand3D.tsx](file:///d:/repository/personal/beikao/src/components/table3d/PlayerHand3D.tsx)):
   * Lùi nhẹ `zDist` và nâng `yOff` / chỉnh `scale` (~`0.58–0.65` trên desktop, responsive theo `aspect`) để **thấy trọn 3 lá bài lẫn cổ tay + tay áo tuxedo trắng + khuy măng sét vàng** ở góc dưới trái/giữa giống *The Poker Saint*.
   * **Elastic Push-apart & Tilt (*Balatro*):** Khi rê chuột qua 1 lá bài, lá đó nhấc lên theo **spring physics (có overshoot nhẹ)** thay cho `lerp` đều, hơi nghiêng 3D theo con trỏ để bắt sáng ánh vàng, đồng thời đẩy nhẹ 2 lá bên cạnh dạt ra một chút để chống bấm nhầm và tạo cảm giác "mân mê bài" cực đã tay.
   * **Trọng lực nặn bài & Cổ tay recoil (*Card Shark*):** Khi kéo lật, lá bài hơi kéo nhẹ về phía mắt + tăng viền sáng vàng theo `%` kéo; qua ngưỡng lật (~32–35%) thì bật **"tách!"** dứt khoát có overshoot. `TuxedoHandMesh` giật nhẹ cổ tay (wrist recoil) mỗi khi đón 1 lá bài bay vào tay và hơi nghiêng theo lực kéo lật.
   * **Landing settle cho `Card3D`:** Bài đối thủ khi lật xong có nhịp đáp nảy nhẹ lúc chạm mặt nỉ thay vì đặt phẳng lì.
3. **Căn lại góc camera & vị trí nameplate đối thủ** ([TableScene3D.tsx](file:///d:/repository/personal/beikao/src/components/table3d/TableScene3D.tsx), [Seat3D.tsx](file:///d:/repository/personal/beikao/src/components/table3d/Seat3D.tsx)):
   * Nâng nhẹ `DEFAULT_CAM_TARGET.y` và chỉnh `DEFAULT_CAM_POS` / `fov` để khung hình mặc định bao trọn: **tay cầm 3 lá bài (dưới) → bàn nỉ & bộ bài (giữa) → 3 lá bài + nameplate đối thủ đối diện (trên) → cửa sổ mặt trời Art Deco (hậu cảnh)**.
   * Hạ nhẹ `<Html>` nameplate trên `Seat3D` (hoặc neo gần vai/trên đầu vừa tầm `y ≈ 0.96–1.05`) để không bao giờ bị cắt khỏi mép trên ở màn 16:9 và 4:3.
   * Nới `spread` 3 lá bài đối thủ từ `0.25` lên `~0.30` (theo `pose.scale`) để 3 lá đọc rõ ràng hơn, ít đè góc nhau.

**Tiêu chí hoàn thành (Acceptance Criteria):**
* Trong pha `DEALING` (3D), 100% diện tích 3 lá bài trên tay và tay áo tuxedo nhìn thấy rõ, **không có bất kỳ nút HUD nào đè lên lá bài** ở cả desktop (16:9, 16:10, 4:3) và mobile.
* Nhìn thấy trọn nameplate + badge `"Đang lật X/3"` của đối thủ đối diện ngay ở góc camera mặc định mà không cần xoay chuột phải.

---

### P0.2 — Xây dựng hệ thống Âm thanh (SFX + Ambient BGM tùy chọn)
**Hiện trạng:** Không có bất kỳ module âm thanh nào trong `src/`.

**Hạng mục triển khai:**
1. **Tạo bộ tổng hợp âm thanh Web Audio API thuần (`src/utils/sound.ts`)** — 0 KB asset tải thêm, độ trễ ~0ms, tự unlock `AudioContext` ở thao tác click/touch đầu tiên, áp dụng kỹ thuật **Foley đa lớp** (*Buckshot Roulette*) + **Pitch-Escalation** (*Balatro*):
   * `playShuffle()`: Tiếng xào bài riffle ngắn (lọc nhiễu băng thông nhịp nhanh) khi mở pha `BETTING`.
   * `playChipClick()` / `playChipStack()`: Foley đa lớp gồm 2–3 tiếng sứ/gỗ *clink* lệch nhau `18–30ms` tạo cảm giác chồng phỉnh va nhau thật khi đặt cược và chốt tiền.
   * `playCardDeal()`: Tiếng vút giấy trượt trên nỉ theo nhịp `DEAL_STEP_MS` khi chia bài.
   * `playCardHover()`: Micro-foley tiếng sột soạt giấy cực nhỏ (~20ms, âm lượng thấp) khi rê qua từng lá bài trên tay 3D.
   * `playCardFlip(isSelf, flipIndex)`: Foley 2 lớp (*paper slide* dải cao ~35ms + *card snap* dải trung ~15ms) kèm **tăng cao độ theo thứ tự lật** (`pitch 1.0 → 1.12 → 1.28`) cho lá 1 → 2 → 3; tiếng mình ấm/rõ hơn, tiếng đối thủ nhỏ & xa hơn.
   * `playTimerTick(urgent)`: Tiếng tích-tắc nhẹ trong 5 giây cuối của `BETTING` / `DEALING`.
   * `playWin()` / `playLose()` / `playCaoJackpot()`: **Acoustic Tension** — hạ nhẹ nền 1 nhịp trước cao trào, thả cú **sub-bass thud** trầm ấm + hợp âm brass/chuông vàng 1930s khi thắng lớn (**Ba Tiên / Cào 9 / thắng hũ Cào Rùa**), hợp âm sáng ngắn khi thắng thường, trầm ngắn khi thua.
   * `playTableSlam()`: Tiếng đập bàn gỗ trầm nặng ("BÙM!") cho hành động *Đập bàn!* kiểu *The Poker Saint*.
   * `playChipRollTick(step)`: Tiếng tick ngắn tăng dần cao độ đồng bộ với bộ đếm số dư chip nhảy số lúc chốt kết quả.
   * `playChatPop()` / `playReaction()` / `playUiClick()`: Âm thanh phản hồi mềm mại cho chat, emoji, bấm nút.
2. **Nhạc nền & Không gian Salon 1930s (tùy chọn, tách kênh riêng với SFX):**
   * Tiếng nền phòng salon cực nhẹ (rì rầm xa sau dây nhung + vòng hòa âm Jazz/Swing 1930s êm dịu procedural hoặc lazy-load track nhẹ), mặc định âm lượng thấp/tắt theo tùy chọn.
3. **Lưu tùy chọn & UI điều khiển nhanh** ([prefs.ts](file:///d:/repository/personal/beikao/src/utils/prefs.ts), [AppearancePanel.tsx](file:///d:/repository/personal/beikao/src/components/AppearancePanel.tsx), [GameTable.tsx](file:///d:/repository/personal/beikao/src/components/GameTable.tsx)):
   * Thêm `sfxEnabled` (default `true`), `sfxVolume` (`0..1`), `bgmEnabled` (default `false`) vào `usePrefs` (localStorage).
   * Thêm nút bật/tắt tiếng nhanh `🔊 / 🔇` ngay trên thanh HUD trên cùng (cạnh nút `🎬 3D`).
   * Tự động hạ/tắt BGM khi mở video YouTube nạp chip trong [WalletPanel.tsx](file:///d:/repository/personal/beikao/src/components/WalletPanel.tsx) để không bị chồng âm thanh.

**Tiêu chí hoàn thành:**
* Mọi sự kiện cốt lõi (xào, chia, đặt cược, lật từng lá mình & đối thủ, 5s cuối, chốt thắng/thua, chat) đều có âm thanh rõ ràng, không chói tai, không gây lỗi `AudioContext` trên Safari/Chrome khi chưa tương tác.
* Tắt tiếng 1 chạm trên HUD có hiệu lực ngay lập tức và được nhớ qua reload.

---

## P1 — Nâng tầm Game Menu, Mỹ thuật 3D & Cảm giác "Thần Bài"

### P1.0 — Tái thiết kế Game Menu (Từ Web Form → Main Menu chuẩn game PC/Indie)
**Hiện trạng ([HomePage.tsx](file:///d:/repository/personal/beikao/src/pages/HomePage.tsx)):**
* Giao diện hiện tại là một form căn giữa (`Tạo phòng | Vào mã | Tìm phòng`) đặt trên nền SVG tĩnh — mới ở mức "vào chơi được", chưa tạo cảm giác bước vào một tựa game thực thụ như *The Poker Saint*, *Liar's Bar*, hay *Balatro*.
* Người chơi phải vào tận trong phòng mới thấy được tùy chọn **Chế độ chơi**, **Lưng bài**, **Âm thanh**, hay **3D/2D**; đồng thời không có nơi xem **Luật Bài Cào** hay **Thống kê cá nhân** (dù D1 đã lưu sẵn `rounds / wins / net`).

**Hạng mục triển khai:**
1. **Bố cục Main Menu điện ảnh (Cinematic Title Screen — kiểu Steam/PC):**
   * **Nền sống phía sau (Live Backdrop):** Tái sử dụng cảnh 3D `SalonRoom3D + CardTable3D + DeckShoe3D` (hoặc bản nhẹ 3 lá bài vàng xoay lơ lửng + ánh đèn spotlight cửa sổ Art Deco khi tắt 3D) với camera **tự động lia chậm quanh bàn bài dưới ánh nến** — vào trang chủ là thấy ngay không khí *Đại Sảnh Thượng Hải 1930* sống động.
   * **Bố cục bất đối xứng hiện đại (Left Editorial Menu + Right Live Stage):**
     * **Cột trái:** Marquee logo **BEIKAO `三張`**, thẻ người chơi gọn (Tên + Avatar chỉnh nhanh inline + Số dư ngân khố + Badge thành tích), và **danh sách mục menu dọc kiểu game thật** có gạch vàng trượt & tiếng hover:
       1. **Chơi ngay / Chơi với Bot** *(Primary CTA nổi bật nhất)*
       2. **Tạo sảnh riêng** *(mở drawer/modal cấu hình nhanh)*
       3. **Tìm sảnh công khai** *(kèm chấm xanh live count: `● X sảnh đang mở`)*
       4. **Vào bằng mã phòng** *(hỗ trợ dán cả link mời `...?room=BAC-XXXX` tự tách mã + bấm `Enter` vào thẳng)*
       5. **Tủ đồ & Giao diện** *(chọn trước lưng bài Trống Đồng/Phượng Hoàng/Hoa Sen, phỉnh, bật/tắt 3D, SFX/BGM)*
       6. **Luật chơi & Bảng điểm** *(modal hướng dẫn trực quan có hình 3 lá mẫu: `Ba Tiên > 9 nút (Cào) > ... > 0 nút (Bù)` + giải thích nhanh Cào cái vs Cào rùa)*
     * **Góc trên phải:** Thanh `WalletPanel` (Ngân khố + Quà ngày + Nạp chip) + nút `🔊 / 🔇` + nút `Hồ sơ & Thành tích` (hiển thị số ván, tỉ lệ thắng, tổng lãi/lỗ từ D1).
2. **Nâng cấp luồng Tạo phòng nhanh (không cần vào lobby rồi mới mở `⚙`):**
   * Trong modal **Tạo sảnh riêng**, cho chọn trực tiếp:
     * **Tên sảnh** (tùy chọn, VD: *"Sảnh Thượng Hải VIP"*).
     * **Chế độ chơi** dạng 2 thẻ trực quan (**Cào Cái** vs **Cào Rùa** kèm mô tả 1 dòng).
     * **Preset mức cược / luật thưởng** (*Vui vẻ*, *Sát phạt ×2 Ba Tiên*, *Cào Rùa nhanh*).
     * Toggle **Công khai / Riêng tư** (và mã PIN khi lên P3).
3. **Nâng cấp Sảnh công khai (`RoomBrowser.tsx`)**:
   * Thêm bộ lọc nhanh theo chế độ (**Tất cả / Cào cái / Cào rùa**), nút **Vào xem (Spectate)** trực tiếp trên thẻ phòng đã đầy, và trạng thái phòng (**Đang chờ / Đang chia bài**) rõ ràng hơn.
   * Khi chưa có phòng nào mở, hiển thị CTA 1 chạm **"Tạo sảnh mới"** hoặc **"Chơi thử với Bot"** thay vì dòng chữ trống.

**Tiêu chí hoàn thành:**
* Mở trang chủ tạo ấn tượng ngay là một **tựa game bài 3D có chiều sâu** thay vì trang web form; mọi tùy chỉnh cơ bản (tên, chế độ, lưng bài, âm thanh, luật chơi, xem hồ sơ) đều truy cập được ngay từ Main Menu.
* Hỗ trợ đầy đủ phím `Enter` để gửi, dán full link mời tự nhận diện mã phòng, và responsive gọn trên cả mobile dọc.

### P1.1 — Nâng cấp tạo hình nhân vật 3D (`Seat3D.tsx`) & Hậu cảnh (`SalonRoom3D.tsx`)
**Hiện trạng:** Nhân vật đối thủ đang ghép từ các `boxGeometry` vuông sắc cạnh, tương phản gắt với mặt bàn và bài.

**Hạng mục triển khai:**
1. **Tạo hình nhân vật mượt, có chất 1930s & ngôn ngữ cơ thể (*Liar's Bar*)** ([Seat3D.tsx](file:///d:/repository/personal/beikao/src/components/table3d/Seat3D.tsx)):
   * Thay khối thân hình hộp vuông bằng cụm hình học mềm hơn: vai bo tròn (`capsuleGeometry` / `cylinderGeometry` thuôn), cổ áo vest chữ V (lapels) rõ nét, áo sơ mi trắng, nơ bướm / cà vạt, cổ nối đầu tự nhiên.
   * Thêm biến thể phụ kiện theo `seatIndex` (mũ fedora / kính tròn gọng vàng / hoa cài áo / kiểu tóc) để mỗi người chơi quanh bàn có cá tính riêng.
   * **Micro-behaviors theo trạng thái ván:**
     * Đang đặt cược hoặc đang nặn bài (`DEALING`, chưa đủ 3/3) → nhân vật hơi cúi đầu xuống bài, tay nhấc nhẹ; vòng sáng diegetic quanh ghế người chưa lật cuối cùng để tăng hồi hộp.
     * Đã lật xong 3/3 → ngả lưng chờ.
     * Thắng ván (`REVEAL`) → gật đầu/vỗ tay ăn mừng; Thua ván → cúi gằm đầu xuống.
   * Thay vòng halo phẳng của Cái bằng **đồng xu Dealer Button 3D mạ vàng** đặt trực tiếp trên mặt nỉ cạnh vị trí Cái (Diegetic UI).
2. **Camera Director động & Chiều sâu ánh sáng 1930s** ([SalonRoom3D.tsx](file:///d:/repository/personal/beikao/src/components/table3d/SalonRoom3D.tsx), [TableScene3D.tsx](file:///d:/repository/personal/beikao/src/components/table3d/TableScene3D.tsx)):
   * **Dynamic Camera Rig (*Liar's Bar*):** Không khóa chết 1 góc suốt ván — hơi nâng góc nhìn ở `BETTING` để bao quát chồng phỉnh, hơi tập trung vào tay bài ở `DEALING`, và tự động lia nhẹ 1 nhịp + chiếu **spotlight vàng** vào ghế người thắng khi nổ **Ba Tiên / Cào 9 / thắng hũ Cào Rùa** (tôn trọng quyền xoay chuột phải của user nếu user đang tự xoay).
   * Thêm đèn chùm Art Deco / đèn thả ánh vàng ấm phía trên bàn, chỉnh `fog` đỡ tối đen để lộ rõ cột gỗ, dây nhung đỏ và khán giả.
   * Thêm hạt **bụi vàng lơ lửng cực nhẹ** trong luồng ánh sáng cửa sổ Art Deco (*Inscryption* atmosphere) và camera micro-shake nhẹ khi nổ bài lớn / đập bàn.
   * Tối ưu hình học & material dùng chung (`useMemo` shared geometries/materials) để giữ mượt 60 FPS kể cả khi đủ 16 người.

### P1.2 — Nâng cấp toàn diện Hoạt ảnh (Animation & Juice), Chốt tiền & Phím tắt
**Hạng mục triển khai:**
1. **Xào bài riffle thật & Chia bài đúng hướng (`DeckShoe3D.tsx`)**:
   * Nâng cấp animation `BETTING` từ tách 2 cục đơn điệu thành **riffle-shuffle 2 nhịp nhiều tầng lá** (tách → búng xen kẽ → vỗ gọn tụ bài).
   * Lá bắn ra trên đỉnh (`topRef`) trong pha `DEALING` xoay mũi hướng về đúng từng ghế theo thứ tự chia thay vì trượt cố định 1 hướng.
2. **Chuyển tiếp mượt cuối ván — Hết lỗi pop-out (`PlaqueStack3D.tsx`, `Card3D.tsx`)**:
   * **Trượt plaque về người thắng:** Khi sang `REVEAL`, chồng plaque từ người thua trượt mượt về phía người thắng / Cái kèm nảy đáp nhẹ.
   * **Gom bài về tụ (Card Sweep):** Trước khi mở ván mới (`REVEAL → BETTING`), các lá bài cũ trượt nhanh về tụ bài thay vì biến mất phụp 1 cái.
3. **3D Card Reveal Sheen & Impact (`Card3D.tsx`, `PlayerHand3D.tsx`, `TableScene3D.tsx`)**:
   * Thêm **vệt lóe sáng chéo (3D specular sheen / glow burst)** ngay khoảnh khắc lá bài vừa lật ngửa (tương đương `.card-sheen` bản 2D nhưng đẹp hơn trên 3D), nhấn mạnh hơn khi lật trúng lá to (`A/J/Q/K`) hoặc hoàn thành **Cào 9 / Ba Tiên**.
   * Thêm nhịp **anticipation + camera micro-shake** cực ngắn khi lá thứ 3 nổ Ba Tiên, Cào 9, hoặc thắng hũ Cào Rùa.
4. **Stagger `ResultOverlay` & Rolling Chip Counter (*Balatro*)** ([ResultOverlay.tsx](file:///d:/repository/personal/beikao/src/components/ResultOverlay.tsx), [GameTable.tsx](file:///d:/repository/personal/beikao/src/components/GameTable.tsx)):
   * Cho `ResultOverlay` xuất hiện theo nhịp dẫn mắt: **Con dấu thắng/thua đập xuống (`0ms`) → Điểm bật lên (`+120ms`) → Số `±chip` chạy rolling counter (`+220ms`, đồng bộ `playChipRollTick`) → Nút Ván mới trượt vào (`+380ms`)**.
   * Số dư chip trên HUD (`useDisplayedBalance`) cuộn mượt theo nhịp thay vì nhảy thẳng số mới.
5. **Hướng dẫn nhập môn & Phím tắt Desktop** ([PlayerHand3D.tsx](file:///d:/repository/personal/beikao/src/components/table3d/PlayerHand3D.tsx), [GameTable.tsx](file:///d:/repository/personal/beikao/src/components/GameTable.tsx)):
   * Hiển thị gợi ý kéo/nhấp lật bài nhẹ ở ván đầu tiên (tự ẩn khi user đã lật thành công 1 lá).
   * Phím tắt desktop: `1`, `2`, `3` để lật từng lá; `Space` để **Lật tất cả** (`DEALING`) hoặc **Ván mới / Sẵn sàng** (`LOBBY`/`REVEAL`); `R` để reset góc nhìn camera.
6. **Dọn code thừa 2D cũ:**
   * Xóa hoặc tái sử dụng rõ ràng [useChatPopups.ts](file:///d:/repository/personal/beikao/src/components/useChatPopups.ts) và `ChatPopups` trong [Chat.tsx](file:///d:/repository/personal/beikao/src/components/Chat.tsx) (hiện không còn dùng sau khi khung chat luôn hiện góc trái dưới).

---

## P2 — Nâng cấp Gameplay & Giữ chân người chơi (QoL)

### P2.1 — Chế độ Chơi thử với Bot AI (Solo / Lấp chỗ trống)
**Vấn đề:** Phòng hiện yêu cầu tối thiểu 2 người thật mới bắt đầu được; người mới vào sảnh trống không thể trải nghiệm ngay.

**Hạng mục triển khai:**
1. **Nút "Chơi với Bot (Thử ngay)" ở Trang chủ** ([HomePage.tsx](file:///d:/repository/personal/beikao/src/pages/HomePage.tsx)) và nút **"＋ Thêm Bot" / "－ Bỏ Bot"** cho Chủ phòng trong Lobby ([GameTable.tsx](file:///d:/repository/personal/beikao/src/components/GameTable.tsx)):
   * Hai hướng kỹ thuật sạch (chọn 1, khuyến nghị hướng A cho đồng bộ hoàn toàn):
     * **Hướng A (Server-side Bot trong `RoomDO`):** `RoomDO` điều khiển 1–3 bot ảo (tên đậm chất Thượng Hải 1930s như *Hứa Văn Cường*, *Đinh Lực*, *Phùng Trình Trình*, *Cao Tiến*), tự `SET_READY`, tự đặt cược hợp lý sau 1–2s ở pha `BETTING`, và tự lần lượt `FLIP_CARD` từng lá (cách nhau ~0.7–1.4s) ở pha `DEALING` tạo cảm giác bàn thật. **Ưu điểm:** Bạn bè vẫn join chung bàn với Bot được; không ảnh hưởng stats xếp hạng (đánh dấu bot hoặc tách riêng).
     * **Hướng B (Local offline `LocalSession`):** Chạy `GameAuthority` trực tiếp trên trình duyệt cho chế độ luyện tập 1 mình không cần server.
2. **Bảo toàn bất biến công bằng:** Bot sử dụng đúng `GameAuthority` intentions, không bao giờ xem trước bài của người chơi.

### P2.2 — Tiện ích thao tác nhanh trong bàn (QoL)
1. **Nút "Cược lại ván trước (Rebet)" & "Gấp đôi (2×)"** ([BettingBar.tsx](file:///d:/repository/personal/beikao/src/components/table/BettingBar.tsx)):
   * Ghi nhớ mức cược gần nhất của người chơi trong phòng; ở ván tiếp theo chỉ cần 1 bấm để đặt lại đúng mức cũ (tự kẹp trong `[minBet, min(maxBet, balance)]`).
2. **Tùy chọn "Tự động sẵn sàng"** ([GameTable.tsx](file:///d:/repository/personal/beikao/src/components/GameTable.tsx)):
   * Cho phép con bật toggle tự sẵn sàng cho các ván liên tiếp để giảm thao tác lặp lại.
3. **Nạp chip nhanh ngay trong phòng (khi ở Lobby / Reveal):**
   * Khi số dư `< minBet`, hiển thị nút **"＋ Nạp chip"** ngay cạnh thông báo thiếu chip (mở modal [WalletPanel.tsx](file:///d:/repository/personal/beikao/src/components/WalletPanel.tsx) inline) để người chơi không phải rời phòng mất ghế.
4. **Preset luật nhanh & Chế độ "Tiệc Thần Bài" (*The Poker Saint*)** ([SettingsModal.tsx](file:///d:/repository/personal/beikao/src/components/SettingsModal.tsx), [authority.ts](file:///d:/repository/personal/beikao/src/features/room/authority.ts)):
   * `baTienPayout` và `caoPayout` đã có sẵn trong engine nhưng đang mặc định `1×` và nằm sâu trong form số. Thêm 3 nút chọn nhanh:
     * *Cơ bản (1×)*
     * *Sát phạt (Cào 9 ×1.5 · Ba Tiên ×2)*
     * *Cào Rùa tốc độ (hũ nhanh 10s)*
   * **Chế độ phụ "Tiệc Thần Bài" (toggle tùy chọn, mặc định tắt):** Mỗi ván server chọn ngẫu nhiên 1 luật phụ công bằng (provably-fair) cho cả bàn — VD: *Ván Gấp Đôi (Cào 9 ×2)*, *Ván Siêu Tốc (8s đặt cược)*, *Ván Kín (ẩn số tiền cược đối thủ đến khi chốt)* — giúp nhóm bạn chơi lâu không chán.
5. **Tương tác xã hội "Đập bàn!" & Quick Callouts (*The Poker Saint*)** ([Reactions.tsx](file:///d:/repository/personal/beikao/src/components/Reactions.tsx), [Seat3D.tsx](file:///d:/repository/personal/beikao/src/components/table3d/Seat3D.tsx)):
   * Ngoài emoji, thêm nút **"Đập bàn!"** (có cooldown ~3s để chống spam) phát tiếng đập gỗ trầm + làm bàn/camera rung nhẹ trên máy mọi người trong phòng.
   * Thêm vài câu thoại nhanh đậm chất *Thần Bài* (*"Nặn lẹ đi!"*, *"Thần Bài nhập!"*, *"Kiểm bài!"*, *"Toang rồi!"*) hiện dạng bong bóng thoại ngắn phía trên ghế `Seat3D` của người gửi.

---

## P3 — Nâng cấp Multiplayer, Điều hành phòng & Vận hành

### P3.1 — WebSocket Heartbeat (Ping/Pong) & Hiển thị chất lượng mạng
**Hiện trạng:** [cloudflareSession.ts](file:///d:/repository/personal/beikao/src/app/session/cloudflareSession.ts) chưa chủ động ping định kỳ; khi mạng di động rớt ngầm (half-open TCP), client có thể mất 30–60s mới phát hiện để reconnect.

**Hạng mục triển khai:**
* Thêm frame `{ t: 'PING', ts }` ↔ `{ t: 'PONG', ts }` trong [protocol.ts](file:///d:/repository/personal/beikao/src/network/cf/protocol.ts), [roomDO.ts](file:///d:/repository/personal/beikao/cloudflare/src/roomDO.ts), và [cloudflareSession.ts](file:///d:/repository/personal/beikao/src/app/session/cloudflareSession.ts).
* Gửi `PING` mỗi `15s`; nếu không nhận `PONG` trong `5s` → chủ động đóng socket cũ và kích hoạt `reconnect` ngay lập tức.
* Hiển thị chấm trạng thái kết nối + `RTT ms` nhỏ gọn trên HUD (xanh `<100ms`, vàng `<250ms`, đỏ `>250ms` / đang nối lại).

### P3.2 — Quyền điều hành phòng cho Chủ phòng
* **Kick người AFK / mất kết nối** trong pha `LOBBY` (intention `KICK_PLAYER`, server kiểm tra `senderId === hostId && status === 'LOBBY'`).
* **Chuyển quyền Cái thủ công** (`TRANSFER_CAI`) trong `LOBBY` để bạn bè luân phiên làm Cái mà không cần chủ phòng thoát ra vào lại.
* **Phòng khóa mã PIN (tùy chọn)** khi tạo phòng ở [HomePage.tsx](file:///d:/repository/personal/beikao/src/pages/HomePage.tsx) / `RoomDO` (`HELLO` gửi kèm `pin` nếu phòng có khóa).

### P3.3 — Độ ổn định & Kiểm thử tự động
* Bổ sung unit test cho mọi tính năng mới trong `authority.test.ts` (Kick, Transfer Cái, Bot flow, Ping/Pong, Rebet cap).
* Kiểm thử thủ công ma trận đa thiết bị sau mỗi mốc:
  * Desktop 16:9 (Chrome/Edge) + Mobile dọc & ngang (viewport 390×844) + chế độ 2D fallback.
  * 2 người, 4 người, và 8+ người trong cùng 1 phòng (kiểm tra hiệu năng WebGL & chống đè nameplate).
* Chạy đầy đủ trước mỗi lần commit:
  ```bash
  npm run typecheck
  npm run cf:typecheck
  npm run lint
  npm run test
  npm run build
  ```
* Đồng bộ tài liệu [CLAUDE.md](file:///d:/repository/personal/beikao/CLAUDE.md) & [TDD.md](file:///d:/repository/personal/beikao/TDD.md) sau khi hoàn tất các mốc P0–P2.

---

## Lộ trình thực hiện đề xuất (4 Sprint gọn)

1. **Sprint 1 (P0 — Sửa ngay trải nghiệm cốt lõi):**
   * P0.1: Sửa triệt để bố cục HUD 3D + căn camera & `PlayerHand3D` (spring physics có overshoot, elastic push-apart hover, card tilt, cổ tay recoil, landing settle cho `Card3D`) + nameplate đối thủ.
   * P0.2: Xây dựng `src/utils/sound.ts` (Web Audio Foley đa lớp, Pitch-Escalation 3 lá, Acoustic Tension + sub-bass, tiếng đập bàn) + nút Mute trên HUD.
2. **Sprint 2 (P1 — Đánh bóng Game Menu, Art 3D & Animation Juice):**
   * P1.0: Tái thiết kế **Game Menu (`HomePage`)** thành Title Screen điện ảnh (nền 3D lia chậm, menu dọc chuẩn game PC, Tạo phòng chọn sẵn chế độ/preset, Tủ giao diện, Luật chơi trực quan, Hồ sơ thành tích, nâng cấp `RoomBrowser`).
   * P1.1: Nâng cấp model `Seat3D` (tuxedo bo tròn, phụ kiện 1930s, ngôn ngữ cơ thể, Dealer Button 3D) + Dynamic Camera Director + spotlight thắng lớn + bụi vàng & ánh sáng `SalonRoom3D`.
   * P1.2: Riffle-shuffle nhiều tầng & chia bài đúng hướng (`DeckShoe3D`) + trượt plaque & gom bài về tụ + 3D specular reveal sheen & micro-shake + stagger `ResultOverlay` & Rolling Chip Counter + phím tắt `1/2/3/Space/R` + dọn code thừa.
3. **Sprint 3 (P2 — Gameplay & Giữ chân người chơi):**
   * P2.1: Thêm Bot AI chơi thử trong `RoomDO` (chơi được ngay khi có 1 người).
   * P2.2: Rebet, Tự động sẵn sàng, Nạp chip nhanh ngay trong phòng, Preset luật, nút **"Đập bàn!" / Quick Callouts**, và chế độ phụ **Tiệc Thần Bài**.
4. **Sprint 4 (P3 — Chuẩn Production Multiplayer):**
   * P3.1: WebSocket Ping/Pong heartbeat + indicator độ trễ.
   * P3.2: Kick người AFK, Chuyển Cái thủ công, Phòng khóa PIN.
   * P3.3: Regression test + cập nhật docs + deploy lên `main` trên Cloudflare Workers.
