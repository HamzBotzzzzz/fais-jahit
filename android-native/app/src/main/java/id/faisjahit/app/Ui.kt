package id.faisjahit.app

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView

object C {
    val WHITE = Color.parseColor("#FFFFFF")
    val BLACK = Color.parseColor("#171717")
    val BLUE = Color.parseColor("#3867FF")
    val BLUE_DARK = Color.parseColor("#244FE0")
    val BLUE_SOFT = Color.parseColor("#EEF2FF")
    val SURFACE = Color.parseColor("#FAFAFA")
    val LINE = Color.parseColor("#E5E5E5")
    val MUTED = Color.parseColor("#5C5C5C")
    val RED = Color.parseColor("#B3261E")
    val RED_SOFT = Color.parseColor("#FDECEA")
    val GREEN = Color.parseColor("#146C2E")
    val GREEN_SOFT = Color.parseColor("#E6F4EA")
    val AMBER = Color.parseColor("#8A5A00")
    val AMBER_SOFT = Color.parseColor("#FFF4E0")
}

fun Context.dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

fun rounded(fill: Int, stroke: Int? = null, radiusDp: Float = 10f, ctx: Context): GradientDrawable =
    GradientDrawable().apply {
        shape = GradientDrawable.RECTANGLE
        cornerRadius = radiusDp * ctx.resources.displayMetrics.density
        setColor(fill)
        if (stroke != null) setStroke(ctx.dp(1), stroke)
    }

fun Context.vbox(paddingDp: Int = 0): LinearLayout = LinearLayout(this).apply {
    orientation = LinearLayout.VERTICAL
    if (paddingDp > 0) setPadding(dp(paddingDp), dp(paddingDp), dp(paddingDp), dp(paddingDp))
}

fun Context.hbox(): LinearLayout = LinearLayout(this).apply {
    orientation = LinearLayout.HORIZONTAL
    gravity = Gravity.CENTER_VERTICAL
}

fun LinearLayout.add(view: View, topDp: Int = 0, width: Int = ViewGroup.LayoutParams.MATCH_PARENT): View {
    val lp = LinearLayout.LayoutParams(width, ViewGroup.LayoutParams.WRAP_CONTENT)
    if (topDp > 0) lp.topMargin = context.dp(topDp)
    addView(view, lp)
    return view
}

fun Context.text(
    s: String, sizeSp: Float = 15f, color: Int = C.BLACK,
    bold: Boolean = false, serif: Boolean = false
): TextView = TextView(this).apply {
    text = s
    textSize = sizeSp
    setTextColor(color)
    includeFontPadding = true
    setLineSpacing(0f, 1.15f)
    typeface = when {
        serif && bold -> Typeface.create(Typeface.SERIF, Typeface.BOLD)
        serif -> Typeface.SERIF
        bold -> Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        else -> Typeface.SANS_SERIF
    }
}

fun Context.eyebrow(s: String): TextView = text(s.uppercase(), 11f, C.BLUE, bold = true).apply {
    letterSpacing = 0.18f
}

fun Context.primaryButton(label: String, onClick: () -> Unit): Button = Button(this).apply {
    text = label
    isAllCaps = false
    textSize = 15f
    setTextColor(C.WHITE)
    typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
    background = rounded(C.BLUE, radiusDp = 10f, ctx = context)
    minHeight = dp(50)
    setPadding(dp(16), dp(12), dp(16), dp(12))
    setOnClickListener { onClick() }
}

fun Context.secondaryButton(label: String, onClick: () -> Unit): Button = Button(this).apply {
    text = label
    isAllCaps = false
    textSize = 15f
    setTextColor(C.BLACK)
    typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
    background = rounded(C.WHITE, C.LINE, 10f, context)
    minHeight = dp(50)
    setPadding(dp(16), dp(12), dp(16), dp(12))
    setOnClickListener { onClick() }
}

fun Context.dangerButton(label: String, onClick: () -> Unit): Button = Button(this).apply {
    text = label
    isAllCaps = false
    textSize = 15f
    setTextColor(C.RED)
    typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
    background = rounded(C.WHITE, C.RED, 10f, context)
    minHeight = dp(50)
    setPadding(dp(16), dp(12), dp(16), dp(12))
    setOnClickListener { onClick() }
}

fun Context.card(): LinearLayout = vbox(16).apply {
    background = rounded(C.WHITE, C.LINE, 12f, context)
}

fun Context.infoCard(message: String, fill: Int = C.BLUE_SOFT, color: Int = C.BLACK, sizeSp: Float = 14f): LinearLayout =
    vbox(14).apply {
        background = rounded(fill, radiusDp = 10f, ctx = context)
        add(text(message, sizeSp, color))
    }

fun Context.chip(label: String, fill: Int, color: Int): TextView = text(label, 12f, color, bold = true).apply {
    background = rounded(fill, radiusDp = 999f, ctx = context)
    setPadding(dp(10), dp(4), dp(10), dp(4))
    gravity = Gravity.CENTER
}

fun Context.statusChip(status: String): TextView {
    val (fill, color) = when (status) {
        "PENDING" -> C.AMBER_SOFT to C.AMBER
        "COMPLETED" -> C.BLUE_SOFT to C.BLUE_DARK
        "REJECTED", "CANCELLED" -> C.RED_SOFT to C.RED
        "READY", "SHIPPING" -> C.GREEN_SOFT to C.GREEN
        else -> C.GREEN_SOFT to C.GREEN
    }
    return chip(STATUS_SHORT[status] ?: status, fill, color)
}

/** Field form dengan label di atas + error INLINE persis di bawah field. */
class Field(
    ctx: Context, label: String, hint: String = "",
    inputType: Int = InputType.TYPE_CLASS_TEXT, multiline: Boolean = false
) {
    val root: LinearLayout = ctx.vbox()
    val input: EditText = EditText(ctx).apply {
        this.hint = hint
        textSize = 16f
        setTextColor(C.BLACK)
        setHintTextColor(Color.parseColor("#9A9A9A"))
        background = rounded(C.WHITE, C.LINE, 10f, ctx)
        setPadding(ctx.dp(14), ctx.dp(12), ctx.dp(14), ctx.dp(12))
        minHeight = ctx.dp(50)
        this.inputType = inputType
        if (multiline) { minLines = 3; gravity = Gravity.TOP }
    }
    private val errorView: TextView = ctx.text("", 13f, C.RED, bold = true).apply {
        visibility = View.GONE
    }
    init {
        root.add(ctx.text(label, 14f, C.BLACK, bold = true))
        root.add(input, topDp = 6)
        root.add(errorView, topDp = 4)
    }
    var value: String
        get() = input.text.toString()
        set(v) { input.setText(v) }
    fun setError(msg: String?) {
        if (msg.isNullOrBlank()) {
            errorView.visibility = View.GONE
            input.background = rounded(C.WHITE, C.LINE, 10f, input.context)
        } else {
            errorView.text = msg
            errorView.visibility = View.VISIBLE
            input.background = rounded(C.WHITE, C.RED, 10f, input.context)
        }
    }
    fun focus() { input.requestFocus() }
}

fun Context.loadingRow(message: String = "Memuat…"): LinearLayout = hbox().apply {
    gravity = Gravity.CENTER
    setPadding(dp(16), dp(24), dp(16), dp(24))
    addView(ProgressBar(context).apply {
        indeterminateTintList = android.content.res.ColorStateList.valueOf(C.BLUE)
    })
    addView(text("  $message", 15f, C.MUTED))
}

fun Context.emptyState(title: String, message: String): LinearLayout = vbox(20).apply {
    gravity = Gravity.CENTER_HORIZONTAL
    background = rounded(C.SURFACE, C.LINE, 12f, context)
    add(text(title, 17f, C.BLACK, bold = true).apply { gravity = Gravity.CENTER })
    add(text(message, 14f, C.MUTED).apply { gravity = Gravity.CENTER }, topDp = 6)
}

/** Stepper timeline vertikal: selesai=centang hijau, sekarang=biru besar, berikutnya=abu. */
fun Context.stepperView(steps: List<Step>): LinearLayout {
    val root = vbox()
    steps.forEachIndexed { i, step ->
        val row = hbox().apply { gravity = Gravity.TOP }
        val dotCol = vbox().apply { gravity = Gravity.CENTER_HORIZONTAL }
        val dot = text(
            when (step.state) { 2 -> "✓"; 1 -> "●"; else -> "○" },
            if (step.state == 1) 18f else 15f,
            when (step.state) { 2 -> C.GREEN; 1 -> C.BLUE; else -> Color.parseColor("#BDBDBD") },
            bold = true
        ).apply { gravity = Gravity.CENTER; width = dp(32) }
        dotCol.addView(dot)
        if (i < steps.lastIndex) {
            dotCol.addView(View(this@stepperView).apply {
                setBackgroundColor(if (step.state == 2) C.GREEN else C.LINE)
                layoutParams = LinearLayout.LayoutParams(dp(2), dp(26))
            })
        }
        row.addView(dotCol)
        val labelCol = vbox().apply { setPadding(dp(6), dp(2), 0, dp(14)) }
        labelCol.add(text(
            step.label,
            if (step.state == 1) 16f else 15f,
            when (step.state) { 1 -> C.BLACK; 2 -> C.BLACK; else -> C.MUTED },
            bold = step.state == 1
        ))
        if (step.state == 1) labelCol.add(
            text("← order ada di tahap ini sekarang", 13f, C.BLUE_DARK, bold = true), topDp = 2
        )
        row.addView(labelCol, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        root.add(row)
    }
    return root
}

/** Bar chart 7 hari, Canvas custom. */
class BarChartView(ctx: Context, private val data: List<DayCount>) : View(ctx) {
    private val barPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = C.BLACK; textAlign = Paint.Align.CENTER; typeface = Typeface.DEFAULT_BOLD
    }
    private val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = C.MUTED; textAlign = Paint.Align.CENTER
    }
    private val linePaint = Paint().apply { color = C.LINE; strokeWidth = 2f }

    override fun onMeasure(widthSpec: Int, heightSpec: Int) {
        setMeasuredDimension(MeasureSpec.getSize(widthSpec), context.dp(170))
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        if (data.isEmpty()) return
        val max = maxOf(1, data.maxOf { it.count })
        val top = context.dp(26).toFloat()
        val bottom = height - context.dp(34).toFloat()
        val slot = width.toFloat() / data.size
        val barW = slot * 0.52f
        textPaint.textSize = context.dp(13).toFloat()
        labelPaint.textSize = context.dp(11).toFloat()
        canvas.drawLine(0f, bottom, width.toFloat(), bottom, linePaint)
        data.forEachIndexed { i, d ->
            val cx = slot * i + slot / 2
            val h = (bottom - top) * d.count / max
            barPaint.color = if (d.isToday) C.BLACK else C.BLUE
            if (d.count > 0) {
                canvas.drawRoundRect(cx - barW / 2, bottom - h, cx + barW / 2, bottom,
                    context.dp(4).toFloat(), context.dp(4).toFloat(), barPaint)
            } else {
                canvas.drawRect(cx - barW / 2, bottom - context.dp(3), cx + barW / 2, bottom, linePaint)
            }
            canvas.drawText(d.count.toString(), cx, bottom - h - context.dp(6), textPaint)
            val lp = if (d.isToday) textPaint else labelPaint
            canvas.drawText(d.label, cx, bottom + context.dp(16), lp)
            canvas.drawText("${d.date.dayOfMonth}/${d.date.monthValue}", cx, bottom + context.dp(30), labelPaint)
        }
    }
}

/** Bar horizontal per status (view biasa, label utuh). */
fun Context.statusBars(groups: List<Pair<String, Int>>): LinearLayout {
    val root = vbox()
    val max = maxOf(1, groups.maxOfOrNull { it.second } ?: 1)
    groups.forEachIndexed { i, (label, count) ->
        if (i > 0) root.add(View(this).apply { layoutParams = LinearLayout.LayoutParams(1, dp(12)) })
        val head = hbox()
        head.addView(text(label, 14f, C.BLACK), LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        head.addView(text(count.toString(), 14f, C.BLACK, bold = true))
        root.add(head)
        val track = android.widget.FrameLayout(this).apply {
            background = rounded(Color.parseColor("#F0F0F0"), radiusDp = 999f, ctx = context)
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(10))
        }
        if (count > 0) {
            val fill = View(this).apply {
                background = rounded(C.BLUE, radiusDp = 999f, ctx = context)
            }
            track.post {
                val w = (track.width * count / max).coerceAtLeast(dp(10))
                fill.layoutParams = android.widget.FrameLayout.LayoutParams(w, ViewGroup.LayoutParams.MATCH_PARENT)
                track.addView(fill)
            }
        }
        root.add(track, topDp = 5)
    }
    return root
}
