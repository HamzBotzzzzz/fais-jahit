package id.faisjahit.app

import android.app.Activity
import android.app.AlertDialog
import android.app.DatePickerDialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.ArrayAdapter
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.Switch
import android.widget.TextView
import android.widget.Toast
import java.time.LocalDate

class MainActivity : Activity() {
    private lateinit var api: Api
    private lateinit var content: FrameLayout
    private lateinit var bottomNav: LinearLayout
    private var currentTab = "beranda"
    private var backStack: ArrayDeque<() -> Unit> = ArrayDeque()

    // state form pesan
    private data class PickedPhoto(val name: String, val bytes: ByteArray, val ext: String, val bitmap: Bitmap?)
    private var pickedPhotos = mutableListOf<PickedPhoto>()
    private var photoListContainer: LinearLayout? = null
    private var orderIdempotencyKey = newUuid()

    // cache admin
    private var adminOrders: List<Order> = emptyList()
    private var adminPayments: List<Payment> = emptyList()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        api = Api(this)
        window.statusBarColor = C.WHITE
        window.navigationBarColor = C.WHITE
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility =
            View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(C.WHITE)
        }
        // Header brand
        val header = hbox().apply {
            setPadding(dp(20), dp(14), dp(20), dp(10))
            setBackgroundColor(C.WHITE)
        }
        val brandCol = vbox()
        brandCol.add(text("FAIS JAHIT", 21f, C.BLACK, serif = true, bold = true))
        brandCol.add(text("ALTERATION & REPAIR", 9f, C.MUTED, bold = true).apply { letterSpacing = 0.28f })
        header.addView(brandCol, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        header.addView(primaryButton("Pesan") { showTab("pesan") }.apply {
            minHeight = dp(42); setPadding(dp(18), dp(8), dp(18), dp(8))
        })
        root.addView(header)
        root.addView(View(this).apply {
            setBackgroundColor(C.LINE)
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(1))
        })
        content = FrameLayout(this)
        root.addView(content, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        root.addView(View(this).apply {
            setBackgroundColor(C.LINE)
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(1))
        })
        bottomNav = hbox().apply {
            setBackgroundColor(C.WHITE)
            setPadding(dp(4), dp(4), dp(4), dp(8))
        }
        root.addView(bottomNav)
        setContentView(root)
        buildBottomNav()
        showTab("beranda")
    }

    override fun onBackPressed() {
        if (backStack.isNotEmpty()) {
            val back = backStack.removeLast()
            back()
        } else if (currentTab != "beranda") {
            showTab("beranda")
        } else super.onBackPressed()
    }

    private fun buildBottomNav() {
        bottomNav.removeAllViews()
        val tabs = listOf(
            "beranda" to "⌂\nBeranda", "pesan" to "✎\nPesan",
            "lacak" to "◎\nLacak", "admin" to "▦\nAdmin"
        )
        for ((key, label) in tabs) {
            val active = key == currentTab
            val tv = text(label, 12f, if (active) C.BLUE_DARK else C.MUTED, bold = active).apply {
                gravity = Gravity.CENTER
                setPadding(dp(4), dp(8), dp(4), dp(4))
                if (active) background = rounded(C.BLUE_SOFT, radiusDp = 10f, ctx = context)
                isClickable = true
                setOnClickListener { showTab(key) }
            }
            bottomNav.addView(tv, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        }
    }

    private fun setScreen(view: View) {
        content.removeAllViews()
        val scroll = ScrollView(this).apply {
            setBackgroundColor(C.WHITE)
            isFillViewport = true
            addView(view, ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        }
        content.addView(scroll)
    }

    private fun showTab(tab: String) {
        currentTab = tab
        backStack.clear()
        buildBottomNav()
        when (tab) {
            "beranda" -> screenHome()
            "pesan" -> screenOrderForm()
            "lacak" -> screenTrackList()
            "admin" -> screenAdminGate()
        }
    }

    private fun pushScreen(view: View, back: () -> Unit) {
        backStack.addLast(back)
        setScreen(view)
    }

    private fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_LONG).show()

    private fun openUrl(url: String) {
        try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
        catch (e: Exception) { toast("Tidak bisa membuka tautan.") }
    }

    private fun confirmDialog(title: String, message: String, confirmLabel: String,
                              danger: Boolean = false, onConfirm: () -> Unit) {
        AlertDialog.Builder(this)
            .setTitle(title).setMessage(message)
            .setNegativeButton("Batal", null)
            .setPositiveButton(confirmLabel) { _, _ -> onConfirm() }
            .show()
    }

    private fun reasonDialog(title: String, hint: String, confirmLabel: String,
                             onConfirm: (String) -> Unit) {
        val field = Field(this, "Alasan (wajib diisi)", hint, multiline = true)
        val box = vbox(20).apply { add(field.root) }
        val dialog = AlertDialog.Builder(this)
            .setTitle(title).setView(box)
            .setNegativeButton("Batal", null)
            .setPositiveButton(confirmLabel, null)
            .create()
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val reason = field.value.trim()
                if (reason.isBlank()) {
                    field.setError("Alasan wajib diisi supaya customer tahu kenapa.")
                    field.focus()
                } else {
                    dialog.dismiss(); onConfirm(reason)
                }
            }
        }
        dialog.show()
    }

    // ============================================================== BERANDA ==
    private fun screenHome() {
        val root = vbox(20)
        root.add(eyebrow("Studio permak · Weru Lor, Cirebon"))
        root.add(text("Pakaian lama,\nkembali nyaman.", 38f, C.BLACK, serif = true), topDp = 10)
        root.add(text(
            "Layanan permak dan perbaikan pakaian dengan perhatian pada setiap detail. " +
            "Celana kepanjangan, pinggang longgar, resleting macet — bawa ke sini, " +
            "pulang dengan jahitan yang lebih pas.", 16f, C.MUTED), topDp = 12)
        root.add(primaryButton("Pesan Jasa Permak") { showTab("pesan") }, topDp = 20)
        root.add(secondaryButton("Tanya via WhatsApp") {
            openUrl(waLink(Business.WHATSAPP, "Halo FAIS JAHIT, saya mau tanya soal permak pakaian."))
        }, topDp = 10)
        root.add(infoCard("⚠  " + Business.LIMITATION, C.AMBER_SOFT, C.BLACK), topDp = 18)

        root.add(text("Layanan", 26f, C.BLACK, serif = true), topDp = 30)
        root.add(text("Harga final ditentukan admin setelah melihat pakaian — tidak ada biaya tersembunyi.",
            14f, C.MUTED), topDp = 4)
        val servicesBox = vbox()
        root.add(servicesBox, topDp = 12)
        servicesBox.add(loadingRow("Memuat layanan…"))
        Async.run({ api.listServices().filter { it.active } }, { services ->
            servicesBox.removeAllViews()
            if (services.isEmpty()) {
                servicesBox.add(emptyState("Layanan belum tersedia",
                    "Daftar layanan sedang kosong. Tanya langsung via WhatsApp ya."))
            }
            services.forEachIndexed { i, s ->
                val card = card()
                val head = hbox()
                head.addView(text(s.name, 17f, C.BLACK, bold = true),
                    LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
                if (s.priceFrom != null)
                    head.addView(chip("mulai ${formatIDR(s.priceFrom)}", C.BLUE_SOFT, C.BLUE_DARK))
                card.add(head)
                if (s.description.isNotBlank()) card.add(text(s.description, 14f, C.MUTED), topDp = 6)
                servicesBox.add(card, topDp = if (i == 0) 0 else 10)
            }
        }, { err ->
            servicesBox.removeAllViews()
            servicesBox.add(emptyState("Gagal memuat layanan", err))
            servicesBox.add(secondaryButton("Coba lagi") { screenHome() }, topDp = 10)
            // Fallback teks layanan dasar supaya tetap informatif saat offline.
            val fallback = card()
            fallback.add(text("Layanan yang tersedia:", 15f, C.BLACK, bold = true))
            ALTERATION_TYPES.forEach { fallback.add(text("•  $it", 14f, C.MUTED), topDp = 4) }
            servicesBox.add(fallback, topDp = 12)
        })

        root.add(text("Cara pesan", 26f, C.BLACK, serif = true), topDp = 30)
        val steps = listOf(
            "Isi form order + foto pakaian",
            "Admin konfirmasi harga & estimasi — kamu setujui dulu sebelum dikerjakan",
            "Pakaian dijemput (ongkos Rp1.000–Rp3.000) atau kamu antar sendiri (gratis)",
            "Selesai, siap dipakai lagi — lacak statusnya kapan saja di menu Lacak"
        )
        steps.forEachIndexed { i, s ->
            val row = hbox().apply { gravity = Gravity.TOP }
            row.addView(chip("${i + 1}", C.BLUE, C.WHITE))
            row.addView(text(s, 15f, C.BLACK).apply { setPadding(dp(12), dp(2), 0, 0) },
                LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            root.add(row, topDp = if (i == 0) 12 else 14)
        }

        root.add(text("Lokasi workshop", 26f, C.BLACK, serif = true), topDp = 30)
        val loc = card()
        loc.add(text(Business.ADDRESS, 15f, C.BLACK))
        loc.add(secondaryButton("Buka di Google Maps") { openUrl(Business.MAPS_URL) }, topDp = 12)
        loc.add(secondaryButton("Chat WhatsApp ${Business.WHATSAPP}") {
            openUrl(waLink(Business.WHATSAPP, "Halo FAIS JAHIT."))
        }, topDp = 10)
        root.add(loc, topDp = 12)
        root.add(text("FAIS JAHIT — ${Business.TAGLINE}", 13f, C.MUTED).apply {
            gravity = Gravity.CENTER
        }, topDp = 28)
        setScreen(root)
    }

    // ================================================================ PESAN ==
    private fun spinnerOf(items: List<String>): Spinner {
        val sp = Spinner(this)
        sp.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, items)
        sp.background = rounded(C.WHITE, C.LINE, 10f, this)
        sp.setPadding(dp(12), dp(6), dp(12), dp(6))
        sp.minimumHeight = dp(50)
        return sp
    }

    private fun screenOrderForm() {
        orderIdempotencyKey = newUuid()
        pickedPhotos = mutableListOf()
        var step = 1
        val root = vbox(20)
        root.add(eyebrow("Pesan jasa permak"))
        root.add(text("Form order", 30f, C.BLACK, serif = true), topDp = 8)
        root.add(infoCard("⚠  " + Business.LIMITATION, C.AMBER_SOFT), topDp = 12)
        val progress = text("", 14f, C.BLUE_DARK, bold = true)
        root.add(progress, topDp = 18)
        val body = vbox()
        root.add(body, topDp = 8)

        // Field-field (dibuat sekali, nilai bertahan antar langkah)
        val fName = Field(this, "Nama lengkap", "Contoh: Budi Santoso")
        val fWa = Field(this, "Nomor WhatsApp aktif", "Contoh: 081234567890",
            InputType.TYPE_CLASS_PHONE)
        val spClothing = spinnerOf(CLOTHING_TYPES)
        val spAlteration = spinnerOf(ALTERATION_TYPES)
        val fQty = Field(this, "Jumlah pakaian", "1", InputType.TYPE_CLASS_NUMBER)
        fQty.value = "1"
        val fDesc = Field(this, "Jelaskan perbaikan yang dibutuhkan",
            "Contoh: celana kepanjangan, potong 5 cm", multiline = true)
        var pickupMethod = "antar"
        val fAddress = Field(this, "Alamat lengkap penjemputan",
            "Jalan, nomor rumah, patokan", multiline = true)
        val fVillage = Field(this, "Desa / kecamatan", "Contoh: Weru Lor, Weru")
        val fNotes = Field(this, "Catatan lokasi (opsional)", "Contoh: rumah pagar biru")
        val fMaps = Field(this, "Link Google Maps (opsional)", "Tempel link lokasi bila ada")

        fun renderStep() {
            body.removeAllViews()
            val titles = listOf("Data diri", "Detail pakaian", "Jemput / antar", "Periksa & kirim")
            progress.text = "Langkah $step dari 4 — ${titles[step - 1]}"
            when (step) {
                1 -> {
                    body.add(fName.root)
                    body.add(fWa.root, topDp = 16)
                    body.add(text("Nomor ini dipakai admin untuk konfirmasi harga lewat WhatsApp.",
                        13f, C.MUTED), topDp = 8)
                    body.add(primaryButton("Lanjut: detail pakaian") {
                        var ok = true
                        if (fName.value.trim().length < 2) {
                            fName.setError("Nama wajib diisi (minimal 2 huruf)."); ok = false
                        } else fName.setError(null)
                        if (normalizeWhatsapp(fWa.value) == null) {
                            fWa.setError("Nomor WhatsApp tidak valid. Contoh yang benar: 081234567890."); ok = false
                        } else fWa.setError(null)
                        if (ok) { step = 2; renderStep() }
                    }, topDp = 22)
                }
                2 -> {
                    body.add(text("Jenis pakaian", 14f, C.BLACK, bold = true))
                    body.add(spClothing, topDp = 6)
                    body.add(text("Jenis perbaikan", 14f, C.BLACK, bold = true), topDp = 16)
                    body.add(spAlteration, topDp = 6)
                    body.add(fQty.root, topDp = 16)
                    body.add(fDesc.root, topDp = 16)
                    body.add(text("Foto pakaian (maksimal $MAX_IMAGES, tiap foto maks 5 MB)",
                        14f, C.BLACK, bold = true), topDp = 18)
                    body.add(text("Foto membantu admin menentukan harga yang pas.",
                        13f, C.MUTED), topDp = 4)
                    photoListContainer = vbox()
                    body.add(photoListContainer!!, topDp = 10)
                    renderPhotoList()
                    body.add(secondaryButton("＋ Tambah foto dari galeri") { pickPhotos() }, topDp = 10)
                    body.add(primaryButton("Lanjut: jemput / antar") {
                        val qty = fQty.value.trim().toIntOrNull()
                        if (qty == null || qty !in 1..50) {
                            fQty.setError("Jumlah harus antara 1–50."); fQty.focus()
                        } else {
                            fQty.setError(null); step = 3; renderStep()
                        }
                    }, topDp = 22)
                    body.add(secondaryButton("Kembali") { step = 1; renderStep() }, topDp = 10)
                }
                3 -> {
                    val methodBox = vbox()
                    fun methodCard(key: String, title: String, desc: String): LinearLayout {
                        val selected = pickupMethod == key
                        val card = vbox(16).apply {
                            background = rounded(
                                if (selected) C.BLUE_SOFT else C.WHITE,
                                if (selected) C.BLUE else C.LINE, 12f, context)
                            isClickable = true
                            setOnClickListener { pickupMethod = key; renderStep() }
                        }
                        card.add(text((if (selected) "◉ " else "○ ") + title, 16f, C.BLACK, bold = true))
                        card.add(text(desc, 14f, C.MUTED), topDp = 4)
                        return card
                    }
                    methodBox.add(methodCard("jemput", "Jemput ke rumah saya",
                        "Ongkos jemput Rp1.000–Rp3.000, ditentukan admin sesuai jarak."))
                    methodBox.add(methodCard("antar", "Saya antar sendiri ke workshop",
                        "Gratis. Alamat: ${Business.ADDRESS}"), topDp = 10)
                    body.add(methodBox)
                    if (pickupMethod == "jemput") {
                        body.add(fAddress.root, topDp = 18)
                        body.add(fVillage.root, topDp = 16)
                        body.add(fNotes.root, topDp = 16)
                        body.add(fMaps.root, topDp = 16)
                    } else {
                        body.add(secondaryButton("Lihat lokasi workshop di Google Maps") {
                            openUrl(Business.MAPS_URL)
                        }, topDp = 16)
                    }
                    body.add(primaryButton("Lanjut: periksa order") {
                        if (pickupMethod == "jemput" && fAddress.value.trim().length < 8) {
                            fAddress.setError("Alamat penjemputan wajib lengkap (jalan + nomor rumah/patokan).")
                            fAddress.focus()
                        } else {
                            fAddress.setError(null); step = 4; renderStep()
                        }
                    }, topDp = 22)
                    body.add(secondaryButton("Kembali") { step = 2; renderStep() }, topDp = 10)
                }
                4 -> {
                    val review = card()
                    fun line(label: String, value: String) {
                        review.add(text(label, 12f, C.MUTED, bold = true), topDp = 10)
                        review.add(text(value, 15f, C.BLACK), topDp = 2)
                    }
                    review.add(text("Ringkasan order", 18f, C.BLACK, bold = true))
                    line("Nama", fName.value.trim())
                    line("WhatsApp", normalizeWhatsapp(fWa.value) ?: fWa.value)
                    line("Pakaian", "${spClothing.selectedItem} × ${fQty.value.trim()} — ${spAlteration.selectedItem}")
                    if (fDesc.value.isNotBlank()) line("Deskripsi", fDesc.value.trim())
                    line("Foto", if (pickedPhotos.isEmpty()) "Tidak ada foto" else "${pickedPhotos.size} foto terlampir")
                    line("Penyerahan", if (pickupMethod == "jemput")
                        "Dijemput dari: ${fAddress.value.trim()}${if (fVillage.value.isNotBlank()) ", " + fVillage.value.trim() else ""} (ongkos ditentukan admin Rp1.000–Rp3.000)"
                    else "Antar sendiri ke workshop (gratis)")
                    line("Harga", "Ditentukan admin setelah melihat order. Kamu menyetujui harga dulu sebelum pakaian dikerjakan.")
                    body.add(review)
                    val submitBtn = primaryButton("Kirim order sekarang") {}
                    body.add(submitBtn, topDp = 20)
                    submitBtn.setOnClickListener {
                        submitBtn.isEnabled = false
                        submitBtn.text = "Mengirim… jangan tutup aplikasi"
                        val wa = normalizeWhatsapp(fWa.value)!!
                        val token = randomToken()
                        Async.run({
                            val imagePaths = pickedPhotos.map { photo ->
                                val path = api.uploadOrderImage(orderIdempotencyKey, photo.bytes, photo.ext)
                                mapOf("path" to path, "name" to photo.name)
                            }
                            val payload = mapOf<String, Any?>(
                                "idempotency_key" to orderIdempotencyKey,
                                "token_hash" to sha256Hex(token),
                                "customer_name" to fName.value.trim(),
                                "whatsapp" to wa,
                                "clothing_type" to spClothing.selectedItem.toString(),
                                "alteration_type" to spAlteration.selectedItem.toString(),
                                "quantity" to (fQty.value.trim().toIntOrNull() ?: 1),
                                "description" to fDesc.value.trim(),
                                "pickup_method" to pickupMethod,
                                "pickup_address" to if (pickupMethod == "jemput") fAddress.value.trim() else "",
                                "pickup_village" to if (pickupMethod == "jemput") fVillage.value.trim() else "",
                                "pickup_notes" to if (pickupMethod == "jemput") fNotes.value.trim() else "",
                                "maps_link" to if (pickupMethod == "jemput") fMaps.value.trim() else "",
                                "image_paths" to imagePaths
                            )
                            api.submitOrder(payload)
                        }, { order ->
                            if (!order.duplicate) saveTrackedOrder(order.orderNumber, token, order.customerName)
                            screenOrderSuccess(order, if (order.duplicate) null else token)
                        }, { err ->
                            submitBtn.isEnabled = true
                            submitBtn.text = "Kirim order sekarang"
                            AlertDialog.Builder(this)
                                .setTitle("Order belum terkirim")
                                .setMessage("$err\n\nData yang kamu isi tidak hilang. Periksa koneksi lalu tekan Kirim lagi.")
                                .setPositiveButton("Mengerti", null).show()
                        })
                    }
                    body.add(secondaryButton("Kembali ubah data") { step = 3; renderStep() }, topDp = 10)
                }
            }
        }
        renderStep()
        setScreen(root)
    }

    private fun renderPhotoList() {
        val box = photoListContainer ?: return
        box.removeAllViews()
        if (pickedPhotos.isEmpty()) {
            box.add(text("Belum ada foto dipilih.", 14f, C.MUTED))
            return
        }
        pickedPhotos.forEachIndexed { i, photo ->
            val row = hbox().apply {
                background = rounded(C.SURFACE, C.LINE, 10f, context)
                setPadding(dp(10), dp(8), dp(10), dp(8))
            }
            if (photo.bitmap != null) {
                row.addView(ImageView(this).apply {
                    setImageBitmap(photo.bitmap)
                    scaleType = ImageView.ScaleType.CENTER_CROP
                    layoutParams = LinearLayout.LayoutParams(dp(52), dp(52))
                })
            }
            row.addView(text(photo.name, 13f, C.BLACK).apply { setPadding(dp(10), 0, dp(6), 0) },
                LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            row.addView(secondaryButton("Hapus") {
                pickedPhotos.removeAt(i); renderPhotoList()
            }.apply { minHeight = dp(40); setPadding(dp(12), dp(4), dp(12), dp(4)) })
            box.add(row, topDp = if (i == 0) 0 else 8)
        }
    }

    private fun pickPhotos() {
        if (pickedPhotos.size >= MAX_IMAGES) {
            toast("Maksimal $MAX_IMAGES foto per order."); return
        }
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            type = "image/*"
            addCategory(Intent.CATEGORY_OPENABLE)
            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
        }
        @Suppress("DEPRECATION")
        startActivityForResult(intent, 1001)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != 1001 || resultCode != RESULT_OK || data == null) return
        val uris = mutableListOf<Uri>()
        data.clipData?.let { cd -> for (i in 0 until cd.itemCount) uris.add(cd.getItemAt(i).uri) }
        data.data?.let { if (uris.isEmpty()) uris.add(it) }
        for (uri in uris) {
            if (pickedPhotos.size >= MAX_IMAGES) { toast("Maksimal $MAX_IMAGES foto."); break }
            try {
                val bytes = contentResolver.openInputStream(uri)?.readBytes()
                    ?: throw ApiException("Foto tidak bisa dibaca.")
                if (bytes.isEmpty()) { toast("Ada foto kosong, dilewati."); continue }
                if (bytes.size > MAX_IMAGE_BYTES) {
                    toast("Foto lebih dari 5 MB, dilewati. Pilih foto yang lebih kecil."); continue
                }
                val ext = sniffImageExt(bytes)
                if (ext == null) { toast("Format foto harus JPG, PNG, atau WebP."); continue }
                var name = "foto.${ext}"
                contentResolver.query(uri, null, null, null, null)?.use { c ->
                    val idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (idx >= 0 && c.moveToFirst()) name = c.getString(idx) ?: name
                }
                val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                pickedPhotos.add(PickedPhoto(name, bytes, ext, bmp))
            } catch (e: Exception) {
                toast("Gagal membaca foto: ${e.message}")
            }
        }
        renderPhotoList()
    }

    private fun screenOrderSuccess(order: Order, token: String?) {
        val root = vbox(20)
        root.add(text("✓", 44f, C.GREEN, bold = true).apply { gravity = Gravity.CENTER })
        root.add(text("Order terkirim!", 28f, C.BLACK, serif = true).apply { gravity = Gravity.CENTER }, topDp = 6)
        root.add(text("Nomor order kamu:", 14f, C.MUTED).apply { gravity = Gravity.CENTER }, topDp = 14)
        root.add(text(order.orderNumber, 34f, C.BLUE_DARK, bold = true).apply { gravity = Gravity.CENTER })
        root.add(infoCard(
            "Admin akan menentukan harga & estimasi, lalu menghubungimu via WhatsApp. " +
            "Pakaian baru dikerjakan setelah kamu menyetujui harga di menu Lacak."), topDp = 18)
        if (token != null) {
            val card = card()
            card.add(text("Kode rahasia pelacakan (simpan baik-baik):", 13f, C.MUTED, bold = true))
            card.add(text(token, 13f, C.BLACK), topDp = 6)
            card.add(text("Order ini juga tersimpan otomatis di menu Lacak pada HP ini.", 13f, C.MUTED), topDp = 8)
            root.add(card, topDp = 14)
            root.add(secondaryButton("Salin nomor + kode pelacakan") {
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("FAIS JAHIT",
                    "Nomor order: ${order.orderNumber}\nKode pelacakan: $token"))
                toast("Tersalin.")
            }, topDp = 12)
        }
        root.add(primaryButton("Lacak order saya") { showTab("lacak") }, topDp = 16)
        root.add(secondaryButton("Kembali ke Beranda") { showTab("beranda") }, topDp = 10)
        setScreen(root)
    }

    // ================================================================ LACAK ==
    private fun trackedOrders(): MutableList<Map<String, String>> {
        val prefs = getSharedPreferences("fais_jahit_tracked", Context.MODE_PRIVATE)
        val raw = prefs.getString("orders", "[]") ?: "[]"
        return try {
            Json.parse(raw).asList().map { m ->
                m.asMap().mapValues { it.value?.toString() ?: "" }
            }.toMutableList()
        } catch (e: Exception) { mutableListOf() }
    }

    private fun saveTrackedOrder(number: String, token: String, name: String) {
        val list = trackedOrders()
        list.removeAll { it["number"] == number }
        list.add(0, mapOf("number" to number, "token" to token, "name" to name))
        getSharedPreferences("fais_jahit_tracked", Context.MODE_PRIVATE)
            .edit().putString("orders", Json.stringify(list)).apply()
    }

    private fun screenTrackList() {
        val root = vbox(20)
        root.add(eyebrow("Lacak order"))
        root.add(text("Order saya", 30f, C.BLACK, serif = true), topDp = 8)
        val saved = trackedOrders()
        if (saved.isEmpty()) {
            root.add(emptyState("Belum ada order tersimpan",
                "Order yang kamu buat dari HP ini akan muncul di sini. Atau masukkan nomor order + kode pelacakan di bawah."),
                topDp = 16)
        } else {
            saved.forEachIndexed { i, item ->
                val card = card().apply {
                    isClickable = true
                    setOnClickListener { openTrackedOrder(item["number"] ?: "", item["token"] ?: "") }
                }
                card.add(text(item["number"] ?: "-", 18f, C.BLACK, bold = true))
                card.add(text("Atas nama ${item["name"] ?: "-"} — ketuk untuk lihat status",
                    14f, C.MUTED), topDp = 4)
                root.add(card, topDp = if (i == 0) 16 else 10)
            }
        }
        root.add(text("Lacak manual", 20f, C.BLACK, serif = true), topDp = 28)
        val fNumber = Field(this, "Nomor order", "Contoh: FJ-00001")
        val fToken = Field(this, "Kode rahasia pelacakan", "Kode yang kamu terima saat order")
        root.add(fNumber.root, topDp = 10)
        root.add(fToken.root, topDp = 14)
        root.add(primaryButton("Lacak sekarang") {
            var ok = true
            if (fNumber.value.isBlank()) { fNumber.setError("Nomor order wajib diisi."); ok = false }
            else fNumber.setError(null)
            if (fToken.value.isBlank()) { fToken.setError("Kode pelacakan wajib diisi."); ok = false }
            else fToken.setError(null)
            if (ok) openTrackedOrder(fNumber.value.trim(), fToken.value.trim(), saveIfFound = true)
        }, topDp = 18)
        setScreen(root)
    }

    private fun openTrackedOrder(number: String, token: String, saveIfFound: Boolean = false) {
        val root = vbox(20)
        root.add(loadingRow("Mengambil status order…"))
        pushScreen(root) { showTab("lacak") }
        Async.run({ api.trackOrder(number, token) }, { order ->
            if (order == null) {
                root.removeAllViews()
                root.add(emptyState("Order tidak ditemukan",
                    "Nomor order atau kode pelacakan salah. Periksa lagi, huruf besar/kecil pada kode berpengaruh."))
                root.add(secondaryButton("Kembali") { showTab("lacak") }, topDp = 14)
            } else {
                if (saveIfFound) saveTrackedOrder(order.orderNumber, token, order.customerName)
                renderTrackedDetail(root, order, token)
            }
        }, { err ->
            root.removeAllViews()
            root.add(emptyState("Gagal memuat order", err))
            root.add(primaryButton("Coba lagi") { openTrackedOrder(number, token, saveIfFound) }, topDp = 14)
            root.add(secondaryButton("Kembali") { showTab("lacak") }, topDp = 10)
        })
    }

    private fun renderTrackedDetail(root: LinearLayout, order: Order, token: String) {
        root.removeAllViews()
        val head = hbox()
        head.addView(text(order.orderNumber, 26f, C.BLACK, serif = true, bold = true),
            LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        head.addView(statusChip(order.status))
        root.add(head)
        root.add(text("${order.clothingType} × ${order.quantity} — ${order.alterationType}",
            15f, C.MUTED), topDp = 4)
        root.add(infoCard(statusExplanation(order),
            if (waitingPriceApproval(order)) C.AMBER_SOFT else C.BLUE_SOFT),
            topDp = 14)
        val stepCard = card()
        stepCard.add(text("Perjalanan order kamu", 17f, C.BLACK, bold = true))
        stepCard.add(stepperView(stepperFor(order)), topDp = 14)
        root.add(stepCard, topDp = 14)

        val priceCard = card()
        priceCard.add(text("Harga", 17f, C.BLACK, bold = true))
        fun priceLine(label: String, value: String) {
            val row = hbox()
            row.addView(text(label, 14f, C.MUTED),
                LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            row.addView(text(value, 15f, C.BLACK, bold = true))
            priceCard.add(row, topDp = 8)
        }
        priceLine("Biaya perbaikan", formatIDR(order.price))
        priceLine(if (order.pickupMethod == "jemput") "Ongkos jemput" else "Antar sendiri",
            if (order.pickupMethod == "antar") "Gratis" else formatIDR(order.pickupFee))
        priceLine("Total", formatIDR(order.total))
        priceLine("Estimasi selesai", formatDateJakarta(order.estimatedCompletion))
        priceLine("Pembayaran", if (order.paid) "Sudah dibayar" else "Belum dibayar")
        if (order.adminNoteVisible.isNotBlank())
            priceCard.add(infoCard("Catatan admin: ${order.adminNoteVisible}"), topDp = 12)
        root.add(priceCard, topDp = 14)

        if (customerCanRespondPrice(order)) {
            val approveCard = vbox(16).apply {
                background = rounded(C.AMBER_SOFT, C.AMBER, 12f, context)
            }
            approveCard.add(text("Setujui harga ${formatIDR(order.total)}?",
                20f, C.BLACK, bold = true))
            approveCard.add(text(
                "Admin menunggu keputusanmu. Pakaian baru dikerjakan setelah kamu menyetujui harga ini. Kalau tidak setuju, order akan diajukan untuk dibatalkan.",
                16f, C.BLACK), topDp = 6)
            approveCard.add(primaryButton("Ya, saya setuju harga ini") {
                Async.run({ api.customerRespondPrice(order.orderNumber, token, true) },
                    { updated -> toast("Harga disetujui. Terima kasih!"); renderTrackedDetail(root, updated, token) },
                    { err -> toast(err) })
            }, topDp = 14)
            approveCard.add(dangerButton("Tidak setuju — batalkan saja") {
                confirmDialog("Tolak harga?",
                    "Order akan diajukan pembatalan ke admin. Yakin?",
                    "Ya, tolak harga", danger = true) {
                    Async.run({ api.customerRespondPrice(order.orderNumber, token, false) },
                        { updated -> renderTrackedDetail(root, updated, token) },
                        { err -> toast(err) })
                }
            }, topDp = 10)
            root.add(approveCard, topDp = 14)
        }
        if (order.priceApproved == true && !isTerminal(order.status))
            root.add(infoCard("✓ Harga sudah kamu setujui.", C.GREEN_SOFT, C.GREEN), topDp = 14)
        if (order.cancellationRequested && !isTerminal(order.status))
            root.add(infoCard("Permintaan pembatalanmu sedang menunggu keputusan admin.", C.AMBER_SOFT), topDp = 14)

        root.add(secondaryButton("Chat admin via WhatsApp") {
            openUrl(waLink(Business.WHATSAPP,
                "Halo FAIS JAHIT, saya mau tanya order ${order.orderNumber}."))
        }, topDp = 16)
        when (customerCancelMode(order.status)) {
            "direct" -> root.add(dangerButton("Batalkan order ini") {
                reasonDialog("Batalkan order", "Kenapa dibatalkan?", "Ya, batalkan order") { reason ->
                    Async.run({ api.customerRequestCancel(order.orderNumber, token, reason) },
                        { updated -> renderTrackedDetail(root, updated, token) },
                        { err -> toast(err) })
                }
            }, topDp = 10)
            "request" -> if (!order.cancellationRequested) root.add(dangerButton("Minta pembatalan ke admin") {
                reasonDialog("Minta pembatalan", "Kenapa ingin dibatalkan?", "Kirim permintaan") { reason ->
                    Async.run({ api.customerRequestCancel(order.orderNumber, token, reason) },
                        { updated -> toast("Permintaan terkirim ke admin."); renderTrackedDetail(root, updated, token) },
                        { err -> toast(err) })
                }
            }, topDp = 10)
        }
        if (order.history.isNotEmpty()) {
            root.add(text("Riwayat status", 20f, C.BLACK, serif = true), topDp = 26)
            order.history.reversed().forEach { h ->
                val c = card()
                c.add(text(STATUS_LABELS[h.toStatus] ?: h.toStatus, 15f, C.BLACK, bold = true))
                c.add(text(formatDateTimeJakarta(h.createdAt), 13f, C.MUTED), topDp = 2)
                if (h.note.isNotBlank()) c.add(text(h.note, 14f, C.MUTED), topDp = 4)
                root.add(c, topDp = 10)
            }
        }
        root.add(secondaryButton("Muat ulang status") {
            openTrackedOrder(order.orderNumber, token)
        }, topDp = 20)
    }
    // ================================================================ ADMIN ==
    private fun screenAdminGate() {
        if (!api.hasSession) { screenAdminLogin(); return }
        val root = vbox(20)
        root.add(loadingRow("Memeriksa sesi admin…"))
        setScreen(root)
        Async.run({ api.ensureAdminSession() }, { ok ->
            if (ok) loadAdminData { screenAdminDashboard() } else screenAdminLogin()
        }, { screenAdminLogin() })
    }

    private fun screenAdminLogin() {
        val root = vbox(20)
        root.add(eyebrow("Panel admin"))
        root.add(text("Login admin", 30f, C.BLACK, serif = true), topDp = 8)
        root.add(text("Masuk dengan email + password admin yang dibuat di Supabase.",
            14f, C.MUTED), topDp = 6)
        val fEmail = Field(this, "Email admin", "nama@email.com",
            InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS)
        val fPass = Field(this, "Password", "Password admin",
            InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)
        root.add(fEmail.root, topDp = 18)
        root.add(fPass.root, topDp = 14)
        val btn = primaryButton("Masuk ke dashboard") {}
        root.add(btn, topDp = 20)
        btn.setOnClickListener {
            var ok = true
            if (!fEmail.value.contains("@")) { fEmail.setError("Email tidak valid."); ok = false }
            else fEmail.setError(null)
            if (fPass.value.isEmpty()) { fPass.setError("Password wajib diisi."); ok = false }
            else fPass.setError(null)
            if (!ok) return@setOnClickListener
            btn.isEnabled = false; btn.text = "Memeriksa…"
            Async.run({ api.signIn(fEmail.value, fPass.value) }, {
                loadAdminData { screenAdminDashboard() }
            }, { err ->
                btn.isEnabled = true; btn.text = "Masuk ke dashboard"
                AlertDialog.Builder(this).setTitle("Login gagal").setMessage(err)
                    .setPositiveButton("Mengerti", null).show()
            })
        }
        setScreen(root)
    }

    private fun loadAdminData(after: () -> Unit) {
        val root = vbox(20)
        root.add(loadingRow("Memuat data order…"))
        setScreen(root)
        Async.run({
            val orders = api.adminListOrders()
            val payments = try { api.adminListPayments() } catch (e: Exception) { emptyList() }
            orders to payments
        }, { (orders, payments) ->
            adminOrders = orders; adminPayments = payments; after()
        }, { err ->
            root.removeAllViews()
            root.add(emptyState("Gagal memuat data", err))
            root.add(primaryButton("Coba lagi") { loadAdminData(after) }, topDp = 14)
            root.add(secondaryButton("Keluar dari admin") {
                Async.run({ api.signOut() }, { screenAdminLogin() }, { screenAdminLogin() })
            }, topDp = 10)
        })
    }

    private fun adminHeader(root: LinearLayout, title: String) {
        root.add(eyebrow("Panel admin"))
        root.add(text(title, 30f, C.BLACK, serif = true), topDp = 6)
        // Grid menu 4 kolom, semua terlihat
        val menus = listOf(
            "Dashboard" to { screenAdminDashboard() },
            "Order" to { screenAdminOrders() },
            "Layanan" to { screenAdminServices() },
            "Portfolio" to { screenAdminPortfolio() },
            "Customer" to { screenAdminCustomers() },
            "Laporan" to { screenAdminReports() },
            "Pengaturan" to { screenAdminSettings() },
            "Panduan" to { screenAdminGuide() },
            "Keluar" to {
                confirmDialog("Keluar dari admin?", "Kamu harus login lagi untuk masuk.",
                    "Ya, keluar") {
                    Async.run({ api.signOut() }, { screenAdminLogin() }, { screenAdminLogin() })
                }
            }
        )
        var row: LinearLayout? = null
        menus.forEachIndexed { i, (label, action) ->
            if (i % 4 == 0) {
                row = hbox()
                root.add(row!!, topDp = if (i == 0) 16 else 8)
            }
            val active = label == title || (title.startsWith("Detail") && label == "Order")
            val cell = text(label, 13f, if (active) C.BLUE_DARK else C.BLACK, bold = active).apply {
                gravity = Gravity.CENTER
                setPadding(dp(2), dp(12), dp(2), dp(12))
                background = rounded(if (active) C.BLUE_SOFT else C.WHITE,
                    if (active) C.BLUE else C.LINE, 10f, context)
                isClickable = true
                setOnClickListener { action() }
            }
            val lp = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            if (i % 4 != 0) lp.leftMargin = dp(8)
            row!!.addView(cell, lp)
        }
    }

    private fun statCard(label: String, value: String): LinearLayout {
        val c = card()
        c.add(text(value, 26f, C.BLUE_DARK, bold = true))
        c.add(text(label, 13f, C.MUTED, bold = true), topDp = 2)
        return c
    }

    private fun screenAdminDashboard() {
        val root = vbox(20)
        adminHeader(root, "Dashboard")
        val pending = adminOrders.count { it.status == "PENDING" }
        if (pending > 0) {
            root.add(infoCard("🔔 Ada $pending order baru menunggu konfirmasi. Ketuk menu Order untuk menanganinya.",
                C.AMBER_SOFT), topDp = 16)
        }
        // Statistik 2 kolom
        val stats = listOf(
            "Total order" to adminOrders.size.toString(),
            "Menunggu" to pending.toString(),
            "Dikerjakan" to adminOrders.count { it.status in setOf("ITEM_RECEIVED", "IN_PROGRESS") }.toString(),
            "Siap / Dikirim" to adminOrders.count { it.status in setOf("READY", "SHIPPING") }.toString(),
            "Selesai" to adminOrders.count { it.status == "COMPLETED" }.toString(),
            "Pendapatan" to formatIDR(adminPayments.sumOf { it.amount })
        )
        var srow: LinearLayout? = null
        stats.forEachIndexed { i, (label, value) ->
            if (i % 2 == 0) { srow = hbox().apply { gravity = Gravity.TOP }; root.add(srow!!, topDp = 14) }
            val lp = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            if (i % 2 == 1) lp.leftMargin = dp(10)
            srow!!.addView(statCard(label, value), lp)
        }
        // Chart 7 hari
        val chartCard = card()
        chartCard.add(text("Order masuk — 7 hari terakhir", 17f, C.BLACK, bold = true))
        chartCard.add(text("Hari ini ditandai hitam.", 13f, C.MUTED), topDp = 2)
        chartCard.add(BarChartView(this, ordersLast7Days(adminOrders)), topDp = 10)
        if (adminOrders.isEmpty())
            chartCard.add(text("Belum ada order — grafik akan terisi otomatis begitu order pertama masuk.",
                13f, C.MUTED), topDp = 8)
        chartCard.add(text("Pendapatan tercatat 7 hari terakhir: ${formatIDR(revenueLast7Days(adminPayments))}",
            14f, C.BLACK, bold = true), topDp = 12)
        root.add(chartCard, topDp = 16)
        // Chart per status
        val statusCard = card()
        statusCard.add(text("Order per status", 17f, C.BLACK, bold = true))
        statusCard.add(statusBars(ordersPerStatusGroup(adminOrders)), topDp = 14)
        root.add(statusCard, topDp = 14)
        // Order terbaru
        root.add(text("Order terbaru", 22f, C.BLACK, serif = true), topDp = 26)
        if (adminOrders.isEmpty()) {
            root.add(emptyState("Belum ada order",
                "Order customer yang masuk akan tampil di sini."), topDp = 12)
        } else {
            adminOrders.take(5).forEach { o -> root.add(orderCard(o), topDp = 10) }
            root.add(primaryButton("Lihat semua order") { screenAdminOrders() }, topDp = 16)
        }
        root.add(secondaryButton("↻ Muat ulang data") { loadAdminData { screenAdminDashboard() } }, topDp = 14)
        setScreen(root)
    }

    private fun orderCard(order: Order): LinearLayout {
        val card = card()
        val head = hbox().apply { gravity = Gravity.TOP }
        head.addView(text("${order.orderNumber} — ${order.customerName}", 16f, C.BLACK, bold = true),
            LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        head.addView(statusChip(order.status))
        card.add(head)
        card.add(text("${order.clothingType} × ${order.quantity} · ${order.alterationType}",
            14f, C.MUTED), topDp = 4)
        val meta = hbox()
        meta.addView(vbox().apply {
            add(text("Masuk", 12f, C.MUTED, bold = true))
            add(text(formatDateJakarta(order.createdAt.take(10)), 14f, C.BLACK), topDp = 2)
        }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        meta.addView(vbox().apply {
            add(text("Total", 12f, C.MUTED, bold = true))
            add(text(formatIDR(order.total) + if (order.paid) " ✓ lunas" else "", 14f, C.BLACK), topDp = 2)
        }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        card.add(meta, topDp = 10)
        if (order.cancellationRequested && !isTerminal(order.status))
            card.add(infoCard("⚠ Customer meminta pembatalan — buka detail untuk memutuskan.",
                C.AMBER_SOFT), topDp = 10)
        if (waitingPriceApproval(order))
            card.add(infoCard("⏳ Menunggu customer menyetujui harga ${formatIDR(order.total)}. Belum bisa lanjut — buka detail untuk chat customer.", C.AMBER_SOFT), topDp = 10)
        card.add(primaryButton("Detail order") { screenAdminOrderDetail(order.id) }, topDp = 12)
        return card
    }

    private fun screenAdminOrders() {
        val root = vbox(20)
        adminHeader(root, "Order")
        val fSearch = Field(this, "Cari order", "Nomor order atau nama customer")
        root.add(fSearch.root, topDp = 16)
        var filter = "SEMUA"
        val filters = listOf(
            "SEMUA" to "Semua", "PENDING" to "Menunggu", "ACCEPTED" to "Diterima",
            "IN_PROGRESS" to "Dikerjakan", "READY" to "Siap", "COMPLETED" to "Selesai"
        )
        val chipRow = hbox()
        val listBox = vbox()
        fun renderList() {
            listBox.removeAllViews()
            val q = fSearch.value.trim().lowercase()
            val filtered = adminOrders.filter { o ->
                (filter == "SEMUA" || o.status == filter ||
                    (filter == "IN_PROGRESS" && o.status in setOf("ITEM_RECEIVED", "WAITING_FOR_PICKUP", "WAITING_FOR_DROPOFF")) ||
                    (filter == "READY" && o.status == "SHIPPING")) &&
                (q.isEmpty() || o.orderNumber.lowercase().contains(q) ||
                    o.customerName.lowercase().contains(q) || o.whatsapp.contains(q))
            }
            if (filtered.isEmpty()) {
                listBox.add(emptyState("Tidak ada order",
                    "Tidak ada order yang cocok dengan pencarian/filter ini."), topDp = 14)
            } else {
                filtered.forEach { o -> listBox.add(orderCard(o), topDp = 10) }
            }
        }
        fun renderChips() {
            chipRow.removeAllViews()
            val scroll = android.widget.HorizontalScrollView(this).apply {
                isHorizontalScrollBarEnabled = false
            }
            val inner = hbox()
            filters.forEach { (key, label) ->
                val active = filter == key
                val c = chip(label, if (active) C.BLUE else C.WHITE,
                    if (active) C.WHITE else C.BLACK).apply {
                    setPadding(dp(14), dp(8), dp(14), dp(8))
                    isClickable = true
                    setOnClickListener { filter = key; renderChips(); renderList() }
                }
                val lp = LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                lp.rightMargin = dp(8)
                inner.addView(c, lp)
            }
            scroll.addView(inner)
            chipRow.addView(scroll)
        }
        root.add(chipRow, topDp = 14)
        root.add(secondaryButton("↻ Muat ulang data") { loadAdminData { screenAdminOrders() } }, topDp = 12)
        root.add(listBox)
        fSearch.input.addTextChangedListener(object : android.text.TextWatcher {
            override fun afterTextChanged(s: android.text.Editable?) { renderList() }
            override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
        })
        renderChips(); renderList()
        setScreen(root)
    }

    private fun refreshOrderInCache(updated: Order) {
        adminOrders = adminOrders.map { if (it.id == updated.id) updated else it }
    }

    private fun screenAdminOrderDetail(orderId: String, editPrice: Boolean = false) {
        val order = adminOrders.firstOrNull { it.id == orderId }
        if (order == null) { screenAdminOrders(); return }
        val root = vbox(20)
        adminHeader(root, "Detail order")
        val head = hbox().apply { gravity = Gravity.TOP }
        head.addView(text("${order.orderNumber} — ${order.customerName}", 24f, C.BLACK, serif = true, bold = true),
            LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        head.addView(statusChip(order.status))
        root.add(head, topDp = 18)
        if (order.paid) root.add(chip("SUDAH DIBAYAR", C.BLUE_SOFT, C.BLUE_DARK), topDp = 8)
        // Penjelasan state — anti bingung
        root.add(infoCard(statusExplanation(order),
            if (waitingPriceApproval(order)) C.AMBER_SOFT else C.BLUE_SOFT, sizeSp = 17f),
            topDp = 14)
        if (order.cancellationRequested && !isTerminal(order.status)) {
            val warn = vbox(16).apply { background = rounded(C.AMBER_SOFT, C.AMBER, 12f, context) }
            warn.add(text("⚠ Customer meminta pembatalan order ini.", 16f, C.BLACK, bold = true))
            warn.add(dangerButton("Setujui pembatalan") {
                reasonDialog("Setujui pembatalan", "Alasan pembatalan untuk customer",
                    "Ya, batalkan order") { reason ->
                    adminDoTransition(order, "CANCELLED", reason = reason)
                }
            }, topDp = 12)
            warn.add(secondaryButton("Tolak permintaan — order lanjut") {
                Async.run({ api.adminDismissCancel(order.id) }, { updated ->
                    refreshOrderInCache(updated); toast("Permintaan pembatalan ditolak.")
                    screenAdminOrderDetail(order.id)
                }, { err -> toast(err) })
            }, topDp = 10)
            root.add(warn, topDp = 14)
        }
        // Stepper besar
        val stepCard = card()
        stepCard.add(text("Posisi order sekarang", 17f, C.BLACK, bold = true))
        stepCard.add(stepperView(stepperFor(order)), topDp = 14)
        root.add(stepCard, topDp = 14)

        // Info customer & pakaian
        val info = card()
        info.add(text("Detail customer & pakaian", 17f, C.BLACK, bold = true))
        fun infoLine(label: String, value: String) {
            if (value.isBlank()) return
            info.add(text(label, 12f, C.MUTED, bold = true), topDp = 12)
            info.add(text(value, 15f, C.BLACK), topDp = 2)
        }
        infoLine("WhatsApp", "+" + order.whatsapp)
        infoLine("Pakaian", "${order.clothingType} × ${order.quantity} — ${order.alterationType}")
        infoLine("Deskripsi", order.description)
        infoLine("Metode", if (order.pickupMethod == "jemput") "Dijemput dari rumah customer"
            else "Customer antar sendiri ke workshop")
        if (order.pickupMethod == "jemput") {
            infoLine("Alamat jemput", order.pickupAddress)
            infoLine("Desa / kecamatan", order.pickupVillage)
            infoLine("Catatan lokasi", order.pickupNotes)
        }
        infoLine("Order masuk", formatDateTimeJakarta(order.createdAt))
        info.add(primaryButton("Chat customer via WhatsApp") {
            openUrl(waLink(order.whatsapp,
                "Halo ${order.customerName}, ini FAIS JAHIT soal order ${order.orderNumber}."))
        }, topDp = 16)
        if (order.mapsLink.isNotBlank())
            info.add(secondaryButton("Buka lokasi customer di Maps") { openUrl(order.mapsLink) }, topDp = 10)
        root.add(info, topDp = 14)

        // Foto
        if (order.images.isNotEmpty()) {
            val photoCard = card()
            photoCard.add(text("Foto pakaian (${order.images.size})", 17f, C.BLACK, bold = true))
            val photoBox = vbox()
            photoCard.add(photoBox, topDp = 10)
            photoBox.add(loadingRow("Memuat foto…"))
            root.add(photoCard, topDp = 14)
            Async.run({
                order.images.map { img ->
                    val url = img.path?.let { api.adminSignedImageUrl(it) }
                    val bytes = url?.let { api.downloadBytes(it) }
                    bytes?.let { BitmapFactory.decodeByteArray(it, 0, it.size) }
                }
            }, { bitmaps ->
                photoBox.removeAllViews()
                val valid = bitmaps.filterNotNull()
                if (valid.isEmpty()) {
                    photoBox.add(text("Foto tidak bisa dimuat. Coba muat ulang data.", 14f, C.MUTED))
                } else {
                    var prow: LinearLayout? = null
                    valid.forEachIndexed { i, bmp ->
                        if (i % 2 == 0) { prow = hbox().apply { gravity = Gravity.TOP }; photoBox.add(prow!!, topDp = 8) }
                        val iv = ImageView(this).apply {
                            setImageBitmap(bmp)
                            scaleType = ImageView.ScaleType.CENTER_CROP
                            background = rounded(C.SURFACE, C.LINE, 10f, context)
                        }
                        val lp = LinearLayout.LayoutParams(0, dp(150), 1f)
                        if (i % 2 == 1) lp.leftMargin = dp(8)
                        prow!!.addView(iv, lp)
                    }
                }
            }, { photoBox.removeAllViews(); photoBox.add(text("Foto gagal dimuat.", 14f, C.MUTED)) })
        }

        // Harga & aksi utama
        val actionCard = card()
        actionCard.add(text("Harga & tindakan berikutnya", 17f, C.BLACK, bold = true))
        val priceLine = hbox()
        priceLine.addView(text("Total saat ini", 14f, C.MUTED),
            LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        priceLine.addView(text(formatIDR(order.total), 16f, C.BLACK, bold = true))
        actionCard.add(priceLine, topDp = 10)
        val estLine = hbox()
        estLine.addView(text("Estimasi selesai", 14f, C.MUTED),
            LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        estLine.addView(text(formatDateJakarta(order.estimatedCompletion), 15f, C.BLACK, bold = true))
        actionCard.add(estLine, topDp = 6)
        if (order.price != null) {
            actionCard.add(text(
                when (order.priceApproved) {
                    true -> "✓ Harga sudah disetujui customer."
                    false -> "Customer menolak harga dan meminta pembatalan."
                    else -> "Menunggu customer menyetujui harga di menu Lacak."
                }, 14f, if (order.priceApproved == true) C.GREEN else C.AMBER, bold = true), topDp = 10)
        }

        val next = nextAdminAction(order)
        val waitingApproval = waitingPriceApproval(order)
        val showPriceForm = (next?.needsPriceForm == true ||
            order.status in setOf("ACCEPTED", "WAITING_FOR_PICKUP", "WAITING_FOR_DROPOFF")) &&
            (!waitingApproval || editPrice)
        var fPrice: Field? = null
        var fFee: Field? = null
        var fEst: Field? = null
        var estValue: String? = order.estimatedCompletion
        if (showPriceForm && !isTerminal(order.status)) {
            fPrice = Field(this, "Harga final perbaikan (Rp)", "Contoh: 25000",
                InputType.TYPE_CLASS_NUMBER)
            order.price?.let { fPrice.value = it.toString() }
            actionCard.add(fPrice.root, topDp = 16)
            if (order.pickupMethod == "jemput") {
                fFee = Field(this, "Ongkos jemput (Rp1.000–Rp3.000)", "Contoh: 2000",
                    InputType.TYPE_CLASS_NUMBER)
                order.pickupFee?.let { fFee.value = it.toString() }
                actionCard.add(fFee.root, topDp = 14)
            } else {
                actionCard.add(infoCard("Antar sendiri ke workshop — ongkos jemput Rp0 (gratis)."), topDp = 14)
            }
            fEst = Field(this, "Estimasi tanggal selesai", "Ketuk untuk pilih tanggal")
            fEst.value = formatDateJakarta(estValue).takeIf { estValue != null } ?: ""
            fEst.input.isFocusable = false
            fEst.input.setOnClickListener {
                val now = LocalDate.now(JAKARTA)
                DatePickerDialog(this, { _, y, m, d ->
                    estValue = "%04d-%02d-%02d".format(y, m + 1, d)
                    fEst.value = formatDateJakarta(estValue)
                    fEst.setError(null)
                }, now.year, now.monthValue - 1, now.dayOfMonth).show()
            }
            actionCard.add(fEst.root, topDp = 14)
        }

        fun readPriceForm(): Triple<Int?, Int?, String?>? {
            if (!showPriceForm) return Triple(null, null, null)
            val price = fPrice?.value?.trim()?.toIntOrNull()
            val fee = if (order.pickupMethod == "jemput") fFee?.value?.trim()?.toIntOrNull() else 0
            val errors = validateAcceptanceFields(order.pickupMethod, price, fee, estValue)
            fPrice?.setError(errors["price"])
            fFee?.setError(errors["pickupFee"])
            fEst?.setError(errors["estimated"])
            if (errors.isNotEmpty()) {
                // Error inline di bawah field + ringkasan jelas. Bukan banner di atas.
                AlertDialog.Builder(this)
                    .setTitle("Ada yang belum benar")
                    .setMessage(errors.values.joinToString("\n\n") { "• $it" } +
                        "\n\nPerbaiki kolom yang ditandai merah di bawah ini.")
                    .setPositiveButton("Mengerti", null).show()
                return null
            }
            return Triple(price, fee, estValue)
        }

        if (waitingApproval) {
            // GERBANG HARGA: tidak ada tombol lanjut. Satu fokus: tunggu customer.
            val waitCard = vbox(18).apply {
                background = rounded(C.AMBER_SOFT, C.AMBER, 12f, context)
            }
            waitCard.add(text("⏳ MENUNGGU CUSTOMER MENYETUJUI HARGA", 19f, C.BLACK, bold = true))
            waitCard.add(text(formatIDR(order.total), 30f, C.BLACK, bold = true), topDp = 8)
            waitCard.add(text(
                "Order BELUM bisa lanjut ke tahap berikutnya. Customer harus menekan tombol " +
                "\"Ya, saya setuju harga ini\" di menu Lacak pada aplikasi FAIS JAHIT. " +
                "Setelah customer setuju, tombol langkah berikutnya akan muncul sendiri di sini.",
                17f, C.BLACK), topDp = 8)
            waitCard.add(primaryButton("Chat customer via WhatsApp") {
                openUrl(waLink(order.whatsapp,
                    "Halo ${order.customerName}, ini FAIS JAHIT. Order ${order.orderNumber} " +
                    "sudah kami terima, total biayanya ${formatIDR(order.total)}. " +
                    "Mohon buka aplikasi FAIS JAHIT, masuk menu Lacak, lalu tekan " +
                    "\"Ya, saya setuju harga ini\" supaya pakaian bisa segera kami kerjakan. Terima kasih."))
            }, topDp = 16)
            if (!editPrice) {
                waitCard.add(secondaryButton("Ubah harga") {
                    screenAdminOrderDetail(order.id, editPrice = true)
                }, topDp = 10)
            }
            if (order.status in setOf("WAITING_FOR_PICKUP", "WAITING_FOR_DROPOFF")) {
                waitCard.add(text(
                    "Order ini terlanjur lanjut sebelum harga disetujui. Customer tetap bisa " +
                    "menyetujui dari menu Lacak. Atau kembalikan order ke tahap Diterima:",
                    16f, C.BLACK), topDp = 14)
                waitCard.add(secondaryButton("Kembalikan ke tahap Diterima") {
                    confirmDialog("Kembalikan ke tahap Diterima?",
                        "Order ${order.orderNumber} kembali menunggu persetujuan harga customer.",
                        "Ya, kembalikan") {
                        adminDoTransition(order, "ACCEPTED")
                    }
                }, topDp = 10)
            }
            actionCard.add(waitCard, topDp = 18)
            if (editPrice && showPriceForm) {
                actionCard.add(primaryButton("Simpan harga baru") {
                    val form = readPriceForm() ?: return@primaryButton
                    Async.run({
                        api.adminUpdateOrder(order.id, form.first, form.second, form.third)
                    }, { updated ->
                        refreshOrderInCache(updated)
                        toast("Harga baru tersimpan. Customer menyetujui harga yang baru ini.")
                        screenAdminOrderDetail(order.id)
                    }, { err -> toast(err) })
                }, topDp = 14)
                actionCard.add(secondaryButton("Batal ubah harga") {
                    screenAdminOrderDetail(order.id)
                }, topDp = 10)
            }
        } else if (next != null) {
            val mainBtn = primaryButton(next.label) {}
            actionCard.add(mainBtn, topDp = 18)
            mainBtn.setOnClickListener {
                val form = readPriceForm() ?: return@setOnClickListener
                mainBtn.isEnabled = false; mainBtn.text = "Memproses…"
                adminDoTransition(order, next.toStatus,
                    price = form.first, pickupFee = form.second, estimated = form.third)
            }
            if (showPriceForm && next.toStatus != "ACCEPTED") {
                actionCard.add(secondaryButton("Simpan perubahan harga saja") {
                    val form = readPriceForm() ?: return@secondaryButton
                    Async.run({
                        api.adminUpdateOrder(order.id, form.first, form.second, form.third)
                    }, { updated ->
                        refreshOrderInCache(updated)
                        toast("Harga tersimpan. Customer perlu menyetujui ulang bila harga berubah.")
                        screenAdminOrderDetail(order.id)
                    }, { err -> toast(err) })
                }, topDp = 10)
            }
        } else if (!isTerminal(order.status) && order.priceApproved == false) {
            actionCard.add(infoCard(
                "Customer menolak harga dan meminta pembatalan. Hubungi customer, lalu batalkan order dengan alasan di bawah.", C.AMBER_SOFT), topDp = 16)
        } else {
            actionCard.add(infoCard("Order sudah selesai/ditutup. Tidak ada tindakan lanjutan."), topDp = 16)
        }
        // Aksi sekunder
        if (order.status == "READY") {
            actionCard.add(secondaryButton("Customer ambil sendiri — selesaikan") {
                adminDoTransition(order, "COMPLETED")
            }, topDp = 10)
        }
        if (!order.paid && order.price != null && !isTerminal(order.status)) {
            actionCard.add(secondaryButton("Catat pembayaran ${formatIDR(order.total)}") {
                val amount = order.total ?: 0
                confirmDialog("Catat pembayaran?",
                    "Tandai order ini sudah dibayar sebesar ${formatIDR(amount)}?",
                    "Ya, sudah dibayar") {
                    Async.run({
                        api.adminRecordPayment(order.id, amount, "Tunai")
                        api.adminListOrders()
                    }, { orders ->
                        adminOrders = orders
                        Async.run({ api.adminListPayments() }, { adminPayments = it }, {})
                        toast("Pembayaran tercatat.")
                        screenAdminOrderDetail(order.id)
                    }, { err -> toast(err) })
                }
            }, topDp = 10)
        }
        if (order.status == "PENDING") {
            actionCard.add(dangerButton("Tolak order ini") {
                reasonDialog("Tolak order", "Kenapa order ditolak?", "Ya, tolak order") { reason ->
                    adminDoTransition(order, "REJECTED", reason = reason)
                }
            }, topDp = 10)
        }
        if (!isTerminal(order.status) && order.status != "READY" && order.status != "SHIPPING") {
            actionCard.add(dangerButton("Batalkan order") {
                reasonDialog("Batalkan order", "Alasan pembatalan untuk customer",
                    "Ya, batalkan") { reason ->
                    adminDoTransition(order, "CANCELLED", reason = reason)
                }
            }, topDp = 10)
        }
        root.add(actionCard, topDp = 14)

        if (order.history.isNotEmpty()) {
            root.add(text("Riwayat status", 20f, C.BLACK, serif = true), topDp = 26)
            order.history.reversed().forEach { h ->
                val c = card()
                c.add(text(STATUS_LABELS[h.toStatus] ?: h.toStatus, 15f, C.BLACK, bold = true))
                c.add(text(formatDateTimeJakarta(h.createdAt) +
                    if (h.actor == "admin") " · oleh admin" else if (h.actor == "customer") " · oleh customer" else "",
                    13f, C.MUTED), topDp = 2)
                if (h.note.isNotBlank()) c.add(text(h.note, 14f, C.MUTED), topDp = 4)
                root.add(c, topDp = 10)
            }
        }
        root.add(secondaryButton("← Kembali ke daftar order") { screenAdminOrders() }, topDp = 22)
        setScreen(root)
    }

    private fun adminDoTransition(order: Order, to: String, reason: String = "",
                                  price: Int? = null, pickupFee: Int? = null,
                                  estimated: String? = null) {
        Async.run({
            api.adminTransition(order.id, to, reason, price, pickupFee, estimated)
        }, { updated ->
            refreshOrderInCache(updated)
            toast("Status sekarang: ${STATUS_SHORT[updated.status] ?: updated.status}")
            screenAdminOrderDetail(order.id)
        }, { err ->
            AlertDialog.Builder(this).setTitle("Tidak bisa mengubah status")
                .setMessage(err).setPositiveButton("Mengerti", null).show()
            screenAdminOrderDetail(order.id)
        })
    }

    // ------------------------------------------------------------- panduan --
    /** Panduan admin huruf besar, bahasa sederhana — untuk pengelola toko. */
    private fun screenAdminGuide() {
        val root = vbox(20)
        adminHeader(root, "Panduan")
        root.add(text("Cara mengelola order", 28f, C.BLACK, serif = true, bold = true), topDp = 18)
        root.add(infoCard(
            "ATURAN EMAS: Tombol biru besar adalah langkah berikutnya. " +
            "Kalau tombol biru tidak ada, berarti sedang menunggu customer. " +
            "Tidak perlu bingung, tidak ada yang salah.", C.BLUE_SOFT, sizeSp = 18f), topDp = 12)

        val steps = listOf(
            "Order masuk" to "Buka menu Order. Order baru bertanda \"Menunggu\". Ketuk tombol Detail order.",
            "Terima & tentukan harga" to "Isi harga perbaikan, ongkos jemput (Rp1.000–Rp3.000, antar sendiri gratis), dan tanggal perkiraan selesai. Lalu tekan tombol biru besar.",
            "TUNGGU customer menyetujui harga" to "JANGAN lanjut dulu. Customer harus menekan \"Ya, saya setuju harga ini\" di menu Lacak. Kalau lama, tekan tombol Chat customer via WhatsApp untuk mengingatkan.",
            "Atur jemput / antar" to "Setelah harga disetujui, tombol biru muncul lagi. Tekan untuk menjadwalkan penjemputan, atau meminta customer mengantar pakaian.",
            "Pakaian sampai di toko" to "Tekan \"Tandai pakaian sudah diterima\".",
            "Mulai kerjakan" to "Tekan \"Mulai kerjakan\". Jahit seperti biasa.",
            "Selesai jahit" to "Tekan \"Tandai pekerjaan siap\", lalu \"Kirim ke customer\" atau selesaikan langsung kalau customer ambil sendiri.",
            "Terima pembayaran" to "Tekan \"Catat pembayaran\", lalu \"Selesaikan order\". Selesai!"
        )
        steps.forEachIndexed { i, (title, body) ->
            val c = card()
            val head = hbox().apply { gravity = Gravity.TOP }
            head.addView(text("${i + 1}", 26f, C.WHITE, bold = true).apply {
                gravity = Gravity.CENTER
                background = rounded(C.BLUE, radiusDp = 999f, ctx = context)
                setPadding(dp(14), dp(4), dp(14), dp(4))
            })
            head.addView(text(title, 20f, C.BLACK, bold = true).apply {
                setPadding(dp(12), dp(6), 0, 0)
            }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            c.add(head)
            c.add(text(body, 18f, C.BLACK), topDp = 10)
            root.add(c, topDp = 12)
        }

        root.add(text("Kalau bingung: arti status", 24f, C.BLACK, serif = true, bold = true), topDp = 28)
        val meanings = listOf(
            "Menunggu" to "Order baru masuk, belum Bapak/Ibu terima.",
            "Diterima" to "Harga sudah ditentukan. Menunggu customer menyetujui harga.",
            "Dijemput / Diantar" to "Harga sudah disetujui. Pakaian sedang dalam perjalanan ke toko.",
            "Pakaian diterima" to "Pakaian sudah ada di toko, siap dikerjakan.",
            "Dikerjakan" to "Pakaian sedang dijahit.",
            "Siap" to "Jahitan selesai, tinggal diserahkan ke customer.",
            "Dikirim" to "Pakaian dalam perjalanan kembali ke customer.",
            "Selesai" to "Order beres. Tidak ada yang perlu dilakukan.",
            "Ditolak / Dibatalkan" to "Order tidak jadi dikerjakan."
        )
        val meanCard = card()
        meanings.forEachIndexed { i, (label, body) ->
            meanCard.add(text(label, 18f, C.BLACK, bold = true), topDp = if (i == 0) 0 else 16)
            meanCard.add(text(body, 18f, C.BLACK), topDp = 2)
        }
        root.add(meanCard, topDp = 12)
        root.add(infoCard(
            "Ingat: pakaian TIDAK BOLEH dikerjakan sebelum customer menyetujui harga. " +
            "Aplikasi menjaga aturan ini — tombol lanjut sengaja disembunyikan sampai customer setuju.",
            C.AMBER_SOFT, sizeSp = 18f), topDp = 16)
        setScreen(root)
    }

    // ----------------------------------------------------- modul admin lain --
    private fun screenAdminServices() {
        val root = vbox(20)
        adminHeader(root, "Layanan")
        val box = vbox()
        root.add(box, topDp = 16)
        box.add(loadingRow("Memuat layanan…"))
        setScreen(root)
        Async.run({ api.listServices() }, { services ->
            box.removeAllViews()
            services.forEach { s ->
                val card = card()
                val head = hbox()
                head.addView(text(s.name, 16f, C.BLACK, bold = true),
                    LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
                val sw = Switch(this).apply { isChecked = s.active }
                head.addView(sw)
                card.add(head)
                card.add(text(if (s.active) "Aktif — tampil ke customer" else "Nonaktif — disembunyikan",
                    13f, C.MUTED), topDp = 4)
                if (s.description.isNotBlank()) card.add(text(s.description, 14f, C.MUTED), topDp = 6)
                card.add(text("Harga mulai: ${s.priceFrom?.let { formatIDR(it) } ?: "tanya admin"}",
                    14f, C.BLACK), topDp = 8)
                sw.setOnCheckedChangeListener { _, checked ->
                    Async.run({ api.adminUpdateService(s.id, active = checked) },
                        { toast(if (checked) "Layanan diaktifkan." else "Layanan dinonaktifkan."); screenAdminServices() },
                        { err -> toast(err); screenAdminServices() })
                }
                card.add(secondaryButton("Ubah harga mulai") {
                    val f = Field(this, "Harga mulai (Rp) — kosongkan untuk \"tanya admin\"",
                        "Contoh: 15000", InputType.TYPE_CLASS_NUMBER)
                    s.priceFrom?.let { f.value = it.toString() }
                    val dlgBox = vbox(20).apply { add(f.root) }
                    AlertDialog.Builder(this).setTitle(s.name).setView(dlgBox)
                        .setNegativeButton("Batal", null)
                        .setPositiveButton("Simpan") { _, _ ->
                            val v = f.value.trim()
                            Async.run({
                                if (v.isEmpty()) api.adminUpdateService(s.id, clearPrice = true)
                                else api.adminUpdateService(s.id, priceFrom = v.toIntOrNull() ?: 0)
                            }, { toast("Harga tersimpan."); screenAdminServices() },
                                { err -> toast(err) })
                        }.show()
                }, topDp = 12)
                box.add(card, topDp = 10)
            }
        }, { err ->
            box.removeAllViews()
            box.add(emptyState("Gagal memuat layanan", err))
            box.add(primaryButton("Coba lagi") { screenAdminServices() }, topDp = 12)
        })
    }

    private fun screenAdminPortfolio() {
        val root = vbox(20)
        adminHeader(root, "Portfolio")
        root.add(text("Contoh ilustrasi diberi label jelas, bukan diklaim hasil karya. " +
            "Foto asli hasil jahitan bisa ditambah lewat website admin.",
            14f, C.MUTED), topDp = 14)
        val box = vbox()
        root.add(box, topDp = 12)
        box.add(loadingRow("Memuat portfolio…"))
        setScreen(root)
        Async.run({ api.listPortfolio() }, { items ->
            box.removeAllViews()
            if (items.isEmpty()) box.add(emptyState("Portfolio kosong", "Belum ada item portfolio."))
            items.forEach { p ->
                val card = card()
                val head = hbox()
                head.addView(text(p.title, 16f, C.BLACK, bold = true),
                    LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
                val sw = Switch(this).apply { isChecked = p.active }
                head.addView(sw)
                card.add(head)
                card.add(chip(if (p.isIllustration) "Contoh ilustrasi" else "Foto asli",
                    C.BLUE_SOFT, C.BLUE_DARK), topDp = 8)
                if (p.description.isNotBlank()) card.add(text(p.description, 14f, C.MUTED), topDp = 8)
                sw.setOnCheckedChangeListener { _, checked ->
                    Async.run({ api.adminUpdatePortfolioActive(p.id, checked) },
                        { toast("Portfolio diperbarui."); screenAdminPortfolio() },
                        { err -> toast(err); screenAdminPortfolio() })
                }
                box.add(card, topDp = 10)
            }
        }, { err ->
            box.removeAllViews()
            box.add(emptyState("Gagal memuat portfolio", err))
            box.add(primaryButton("Coba lagi") { screenAdminPortfolio() }, topDp = 12)
        })
    }

    private fun screenAdminCustomers() {
        val root = vbox(20)
        adminHeader(root, "Customer")
        val byWa = adminOrders.groupBy { it.whatsapp }
        if (byWa.isEmpty()) {
            root.add(emptyState("Belum ada customer", "Customer muncul setelah order pertama masuk."), topDp = 16)
        } else {
            byWa.entries.sortedByDescending { it.value.size }.forEach { (wa, orders) ->
                val card = card()
                card.add(text(orders.first().customerName, 16f, C.BLACK, bold = true))
                card.add(text("+$wa · ${orders.size} order · terakhir ${orders.first().orderNumber}",
                    14f, C.MUTED), topDp = 4)
                card.add(secondaryButton("Chat via WhatsApp") {
                    openUrl(waLink(wa, "Halo ${orders.first().customerName}, ini FAIS JAHIT."))
                }, topDp = 12)
                root.add(card, topDp = 10)
            }
        }
        setScreen(root)
    }

    private fun screenAdminReports() {
        val root = vbox(20)
        adminHeader(root, "Laporan")
        val totalCard = card()
        totalCard.add(text("Total pendapatan tercatat", 14f, C.MUTED, bold = true))
        totalCard.add(text(formatIDR(adminPayments.sumOf { it.amount }), 30f, C.BLUE_DARK, bold = true), topDp = 4)
        totalCard.add(text("Dari ${adminPayments.size} pembayaran tercatat. " +
            "Catat pembayaran dari halaman detail order.", 13f, C.MUTED), topDp = 6)
        root.add(totalCard, topDp = 16)
        root.add(text("Pendapatan per bulan", 20f, C.BLACK, serif = true), topDp = 24)
        val months = revenuePerMonth(adminPayments)
        if (months.isEmpty()) {
            root.add(emptyState("Belum ada pembayaran", "Pendapatan muncul setelah pembayaran dicatat."), topDp = 12)
        } else {
            val max = months.maxOf { it.second }
            months.forEach { (key, amount) ->
                val card = card()
                val head = hbox()
                head.addView(text(monthLabel(key), 15f, C.BLACK, bold = true),
                    LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
                head.addView(text(formatIDR(amount), 15f, C.BLACK, bold = true))
                card.add(head)
                val track = android.widget.FrameLayout(this).apply {
                    background = rounded(android.graphics.Color.parseColor("#F0F0F0"), radiusDp = 999f, ctx = context)
                    layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(10))
                }
                val fill = View(this).apply { background = rounded(C.BLUE, radiusDp = 999f, ctx = context) }
                track.post {
                    fill.layoutParams = android.widget.FrameLayout.LayoutParams(
                        (track.width * amount / maxOf(1, max)).coerceAtLeast(dp(10)),
                        ViewGroup.LayoutParams.MATCH_PARENT)
                    track.addView(fill)
                }
                card.add(track, topDp = 10)
                root.add(card, topDp = 10)
            }
        }
        root.add(text("Riwayat pembayaran", 20f, C.BLACK, serif = true), topDp = 24)
        if (adminPayments.isEmpty()) {
            root.add(text("Belum ada pembayaran tercatat.", 14f, C.MUTED), topDp = 8)
        } else {
            adminPayments.take(20).forEach { p ->
                val card = card()
                val head = hbox()
                head.addView(text("${p.orderNumber} · ${p.method}", 15f, C.BLACK, bold = true),
                    LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
                head.addView(text(formatIDR(p.amount), 15f, C.GREEN, bold = true))
                card.add(head)
                card.add(text(formatDateTimeJakarta(p.createdAt), 13f, C.MUTED), topDp = 4)
                root.add(card, topDp = 10)
            }
        }
        root.add(secondaryButton("↻ Muat ulang data") { loadAdminData { screenAdminReports() } }, topDp = 18)
        setScreen(root)
    }

    private fun screenAdminSettings() {
        val root = vbox(20)
        adminHeader(root, "Pengaturan")
        val box = vbox()
        root.add(box, topDp = 16)
        box.add(loadingRow("Memuat pengaturan…"))
        setScreen(root)
        Async.run({ api.getSettings() }, { st ->
            box.removeAllViews()
            val fName = Field(this, "Nama bisnis", "FAIS JAHIT")
            val fTagline = Field(this, "Tagline", "Jahitan yang lebih pas.")
            val fWa = Field(this, "WhatsApp bisnis", "6288214989352", InputType.TYPE_CLASS_PHONE)
            val fAddress = Field(this, "Alamat", Business.ADDRESS, multiline = true)
            val fHours = Field(this, "Jam buka", "Setiap hari — konfirmasi via WhatsApp")
            val fAnnounce = Field(this, "Pengumuman (opsional)", "Kosongkan bila tidak ada", multiline = true)
            fName.value = st.str("business_name").ifEmpty { Business.NAME }
            fTagline.value = st.str("tagline").ifEmpty { Business.TAGLINE }
            fWa.value = st.str("whatsapp").ifEmpty { Business.WHATSAPP }
            fAddress.value = st.str("address").ifEmpty { Business.ADDRESS }
            fHours.value = st.str("opening_hours")
            fAnnounce.value = st.str("announcement")
            listOf(fName, fTagline, fWa, fAddress, fHours, fAnnounce).forEachIndexed { i, f ->
                box.add(f.root, topDp = if (i == 0) 0 else 14)
            }
            box.add(primaryButton("Simpan pengaturan") {
                val wa = normalizeWhatsapp(fWa.value)
                if (wa == null) {
                    fWa.setError("Nomor WhatsApp tidak valid. Contoh: 6288214989352."); fWa.focus()
                    return@primaryButton
                }
                fWa.setError(null)
                Async.run({
                    api.adminSaveSettings(mapOf(
                        "business_name" to fName.value.trim(),
                        "tagline" to fTagline.value.trim(),
                        "whatsapp" to wa,
                        "address" to fAddress.value.trim(),
                        "opening_hours" to fHours.value.trim(),
                        "announcement" to fAnnounce.value.trim()
                    ))
                }, { toast("Pengaturan tersimpan.") }, { err -> toast(err) })
            }, topDp = 20)
        }, { err ->
            box.removeAllViews()
            box.add(emptyState("Gagal memuat pengaturan", err))
            box.add(primaryButton("Coba lagi") { screenAdminSettings() }, topDp = 12)
        })
    }
}
