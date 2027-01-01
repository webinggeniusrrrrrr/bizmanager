package com.erocore.bizmanager

import android.content.Intent
import android.net.Uri
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.graphics.Color
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.text.NumberFormat
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

private fun advancedMoney(w: BusinessWorkspace, value: Double): String =
    NumberFormat.getCurrencyInstance(Locale("en", "NG")).apply {
        currency = java.util.Currency.getInstance(w.currencyCode)
        maximumFractionDigits = 2
    }.format(value)

fun advancedDate(value: String?): String {
    if (value.isNullOrBlank() || value == "null") return "Not available"
    return try {
        val date = Instant.parse(value).atZone(ZoneId.of("Africa/Lagos"))
        date.format(DateTimeFormatter.ofPattern("dd|MM|yyyy"))
    } catch (_: Exception) {
        value.take(10)
    }
}

@Composable
private fun AdvancedHeading(title: String, subtitle: String) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(22.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = BorderStroke(1.dp, Line)
    ) {
        Column(
            Modifier.fillMaxWidth()
                .background(androidx.compose.ui.graphics.Brush.linearGradient(listOf(Mint, Color.White)))
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            Text("BIZMANAGER WORKSPACE", color = Green, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = 1.2.sp)
            Text(title, color = Ink, fontSize = 25.sp, fontWeight = FontWeight.ExtraBold)
            Text(subtitle, color = Muted, fontSize = 12.sp, lineHeight = 18.sp)
        }
    }
}

@Composable
private fun AdvancedCard(title: String, subtitle: String = "", content: @Composable ColumnScope.() -> Unit) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = BorderStroke(1.dp, Line)
    ) {
        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
            Text(title, color = Ink, fontWeight = FontWeight.Bold, fontSize = 14.sp)
            if (subtitle.isNotBlank()) Text(subtitle, color = Muted, fontSize = 11.sp)
            content()
        }
    }
}

@Composable
fun SubscriptionScreen(w: BusinessWorkspace, r: AuthRepository, m: Modifier = Modifier) {
    var details by remember { mutableStateOf<JSONObject?>(null) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf("") }
    val context = LocalContext.current
    LaunchedEffect(w.id) {
        try { details = r.loadSubscription(w) } catch (e: Exception) { error = e.message ?: "Could not load subscription." }
        finally { loading = false }
    }
    val status = details?.optString("status", "expired") ?: "expired"
    val trialEnd = details?.optString("trial_ends_at")
    val periodStart = details?.optString("current_period_start")
    val periodEnd = details?.optString("current_period_end")
    val activeTrial = status == "trialing" && !trialEnd.isNullOrBlank() && runCatching { Instant.parse(trialEnd).isAfter(Instant.now()) }.getOrDefault(false)
    val activePaid = status == "active" && !periodEnd.isNullOrBlank() && runCatching { Instant.parse(periodEnd).isAfter(Instant.now()) }.getOrDefault(false)
    LazyColumn(m.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { AdvancedHeading("Subscription & billing", "Check your free trial, paid subscription and workspace access dates.") }
        item {
            AdvancedCard("Current status") {
                Text(
                    when { activeTrial -> "Free 7-day trial"; activePaid -> "Subscription active"; else -> "Subscription required" },
                    color = if (activeTrial || activePaid) Green else Color(0xFFB54708),
                    fontSize = 22.sp, fontWeight = FontWeight.ExtraBold
                )
                Text(when { activeTrial -> "Your business is currently using its free trial."; activePaid -> "Your business subscription is active."; else -> "Workspace access may be paused until the subscription is renewed." }, color = Muted, fontSize = 12.sp)
                if (loading) LinearProgressIndicator(Modifier.fillMaxWidth(), color = Green)
                if (error.isNotBlank()) Text(error, color = Color(0xFFB42318), fontSize = 11.sp)
            }
        }
        item {
            AdvancedCard("Subscription dates", "Dates are shown in day|month|year format.") {
                DateLine("Free trial started", advancedDate(details?.optString("trial_started_at")))
                DateLine("Free trial expires", advancedDate(trialEnd))
                DateLine("Paid subscription started", advancedDate(periodStart))
                DateLine("Paid subscription expires", advancedDate(periodEnd))
            }
        }
        item {
            AdvancedCard("BizManager full access", "One subscription covers the business workspace and invited staff.") {
                Text("₦15,000 / 30 days", color = DeepGreen, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold)
                Text("Includes sales, inventory, customers, expenses, reports, product analysis and the AI business assistant.", color = Muted, fontSize = 12.sp)
                Text("Subscription payments and renewals are managed securely through the BizManager website.", color = Muted, fontSize = 11.sp)
                Button(
                    onClick = { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://bizmanager-two.vercel.app/subscription"))) },
                    modifier = Modifier.fillMaxWidth(),
                    enabled = w.role == "owner",
                    colors = ButtonDefaults.buttonColors(containerColor = Green)
                ) { Text(if (w.role == "owner") "Open subscription page" else "Only the business owner can subscribe") }
            }
        }
    }
}

@Composable
fun DateLine(label: String, value: String) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text(label, color = Muted, fontSize = 11.sp, modifier = Modifier.weight(1f))
        Text(value, color = Ink, fontSize = 11.sp, fontWeight = FontWeight.Bold)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProductAnalysisScreen(w: BusinessWorkspace, r: AuthRepository, m: Modifier = Modifier) {
    var products by remember { mutableStateOf(emptyList<InventoryProduct>()) }
    var snapshot by remember { mutableStateOf<ProductAnalysisSnapshot?>(null) }
    var selectedId by remember { mutableStateOf("") }
    var month by remember { mutableStateOf(LocalDate.now(ZoneId.of("Africa/Lagos")).toString().take(7)) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf("") }
    LaunchedEffect(w.id) {
        try {
            products = r.loadProducts(w)
            snapshot = r.loadProductAnalysis(w)
            if (selectedId.isBlank()) selectedId = products.firstOrNull()?.id.orEmpty()
        } catch (e: Exception) { error = e.message ?: "Could not load product analysis." }
        finally { loading = false }
    }
    val saleMap = snapshot?.sales?.associateBy { it.id }.orEmpty()
    val monthLines = snapshot?.items.orEmpty().filter { line ->
        val sale = saleMap[line.saleId]
        line.productId == selectedId && sale?.status == "completed" && sale.soldAt.startsWith(month)
    }
    val revenue = monthLines.sumOf { it.lineTotal }
    val cost = monthLines.sumOf { it.quantity * it.unitCost }
    val units = monthLines.sumOf { it.quantity }
    val ranking = snapshot?.items.orEmpty().filter { line ->
        val sale = saleMap[line.saleId]
        sale?.status == "completed" && sale.soldAt.startsWith(month) && !line.productId.isNullOrBlank()
    }.groupBy { it.productId!! }.map { (id, lines) ->
        Triple(products.firstOrNull { it.id == id }?.name ?: "Unknown product", lines.sumOf { it.quantity }, lines.sumOf { it.lineTotal })
    }.sortedByDescending { it.second }
    val selectedName = products.firstOrNull { it.id == selectedId }?.name ?: "Select a product"
    LazyColumn(m.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { AdvancedHeading("Product analysis", "Review daily and monthly sales performance for each product.") }
        item {
            AdvancedCard("Analysis filters") {
                var expanded by remember { mutableStateOf(false) }
                ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = !expanded }) {
                    OutlinedTextField(
                        value = selectedName, onValueChange = {}, readOnly = true,
                        label = { Text("Select product") }, trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded) },
                        modifier = Modifier.menuAnchor().fillMaxWidth()
                    )
                    ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                        products.forEach { p ->
                            DropdownMenuItem(text = { Text(p.name) }, onClick = { selectedId = p.id; expanded = false })
                        }
                    }
                }
                OutlinedTextField(
                    value = month, onValueChange = { if (it.length <= 7) month = it },
                    label = { Text("Analysis month (YYYY-MM)") },
                    modifier = Modifier.fillMaxWidth(), singleLine = true
                )
                if (loading) LinearProgressIndicator(Modifier.fillMaxWidth(), color = Green)
                if (error.isNotBlank()) Text(error, color = Color(0xFFB42318), fontSize = 11.sp)
            }
        }
        if (!loading && products.isEmpty()) item { AdvancedCard("No products yet") { Text("Add products before analysing their performance.", color = Muted) } }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                MetricCard("Units sold", units.toString(), Modifier.weight(1f))
                MetricCard("Sales revenue", advancedMoney(w, revenue), Modifier.weight(1f))
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                MetricCard("Estimated cost", advancedMoney(w, cost), Modifier.weight(1f))
                MetricCard("Gross profit", advancedMoney(w, revenue - cost), Modifier.weight(1f))
            }
        }
        item {
            AdvancedCard("Monthly product ranking", "Products ranked by units sold in $month.") {
                if (ranking.isEmpty()) Text("No completed sales for this month.", color = Muted, fontSize = 12.sp)
                ranking.take(10).forEachIndexed { index, row ->
                    Row(Modifier.fillMaxWidth().padding(vertical = 5.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("${index + 1}.", color = Green, fontWeight = FontWeight.Bold, modifier = Modifier.width(24.dp))
                        Text(row.first, color = Ink, fontSize = 11.sp, modifier = Modifier.weight(1f))
                        Text("${row.second.toLong()} sold", color = Muted, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                    }
                    HorizontalDivider(color = Line)
                }
            }
        }
        item {
            AdvancedCard("Daily performance", "Daily revenue for $selectedName.") {
                val daily = monthLines.groupBy { saleMap[it.saleId]?.soldAt?.take(10) ?: "" }
                    .filterKeys { it.isNotBlank() }.toSortedMap()
                    .mapValues { (_, rows) -> rows.sumOf { it.lineTotal } }
                val max = (daily.values.maxOrNull() ?: 0.0).coerceAtLeast(1.0)
                if (daily.isEmpty()) Text("No daily sales data for this product and month.", color = Muted, fontSize = 11.sp)
                daily.forEach { (date, amount) ->
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(date, color = Muted, fontSize = 10.sp)
                            Text(advancedMoney(w, amount), color = Ink, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                        }
                        LinearProgressIndicator(progress = { (amount / max).toFloat().coerceIn(0f, 1f) }, modifier = Modifier.fillMaxWidth(), color = Green, trackColor = Mint)
                    }
                }
            }
        }
    }
}

@Composable
private fun MetricCard(title: String, value: String, modifier: Modifier = Modifier) {
    Card(modifier, colors = CardDefaults.cardColors(containerColor = Mint), shape = RoundedCornerShape(16.dp), border = BorderStroke(1.dp, Color(0xFFDCEDE2))) {
        Column(Modifier.fillMaxWidth().padding(13.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(title, color = Muted, fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
            Text(value, color = DeepGreen, fontSize = 16.sp, fontWeight = FontWeight.ExtraBold)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PaymentSlipsScreen(w: BusinessWorkspace, r: AuthRepository, m: Modifier = Modifier) {
    var products by remember { mutableStateOf(emptyList<InventoryProduct>()) }
    var slips by remember { mutableStateOf(emptyList<PaymentSlipRecord>()) }
    var cart by remember { mutableStateOf(emptyMap<String, Double>()) }
    var search by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var mode by remember { mutableStateOf("create") }
    var selected by remember { mutableStateOf<PaymentSlipRecord?>(null) }
    var loading by remember { mutableStateOf(true) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var notice by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    fun reload() {
        scope.launch {
            loading = true
            try { products = r.loadProducts(w); slips = r.loadPaymentSlips(w) }
            catch (e: Exception) { error = e.message ?: "Could not load payment slips." }
            finally { loading = false }
        }
    }
    LaunchedEffect(w.id) { reload() }
    val filtered = products.filter { (it.name + " " + it.sku).contains(search, true) }
    val total = cart.entries.sumOf { entry ->
        (products.firstOrNull { it.id == entry.key }?.sellingPrice ?: 0.0) * entry.value
    }
    LazyColumn(m.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(11.dp)) {
        item { AdvancedHeading("Payment slips", "Create a barcode payment slip at one counter and collect payment at another.") }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = mode == "create", onClick = { mode = "create"; selected = null; error = ""; notice = "" }, label = { Text("Create slip") })
                FilterChip(selected = mode == "pay", onClick = { mode = "pay"; selected = null; error = ""; notice = "" }, label = { Text("Collect payment") })
            }
        }
        if (error.isNotBlank()) item { Text(error, color = Color(0xFFB42318), fontSize = 11.sp, modifier = Modifier.fillMaxWidth().background(Color(0xFFFFEEEE), RoundedCornerShape(9.dp)).padding(10.dp)) }
        if (notice.isNotBlank()) item { Text(notice, color = Green, fontSize = 11.sp, modifier = Modifier.fillMaxWidth().background(Mint, RoundedCornerShape(9.dp)).padding(10.dp)) }
        if (loading) item { LinearProgressIndicator(Modifier.fillMaxWidth(), color = Green) }
        if (mode == "create") {
            item { AdvancedCard("Select products", "Search and tap a product to add it to the slip.") {
                OutlinedTextField(search, { search = it }, modifier = Modifier.fillMaxWidth(), singleLine = true, label = { Text("Search product or SKU") }, leadingIcon = { Icon(Icons.Default.Search, null) })
                if (search.isBlank()) {
                    Text("Search by product name or SKU to display matching products.", color = Muted, fontSize = 11.sp, modifier = Modifier.padding(vertical = 8.dp))
                } else if (filtered.isEmpty()) {
                    Text("No products match your search.", color = Muted, fontSize = 11.sp, modifier = Modifier.padding(vertical = 8.dp))
                }
                filtered.take(30).forEach { p ->
                    Row(Modifier.fillMaxWidth().clickable { cart = cart + (p.id to ((cart[p.id] ?: 0.0) + 1.0)) }.padding(vertical = 7.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) { Text(p.name, color = Ink, fontWeight = FontWeight.SemiBold, fontSize = 12.sp); Text(p.sku.ifBlank { "No SKU" }, color = Muted, fontSize = 10.sp) }
                        Text(advancedMoney(w, p.sellingPrice), color = Green, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                        Icon(Icons.Default.AddCircle, null, tint = Green, modifier = Modifier.padding(start = 8.dp))
                    }
                    HorizontalDivider(color = Line)
                }
            } }
            item { AdvancedCard("Slip items", "${cart.size} product(s) selected.") {
                if (cart.isEmpty()) Text("Choose products above to begin.", color = Muted, fontSize = 11.sp)
                cart.forEach { (id, qty) ->
                    val p = products.firstOrNull { it.id == id } ?: return@forEach
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) { Text(p.name, color = Ink, fontWeight = FontWeight.SemiBold, fontSize = 11.sp); Text(advancedMoney(w, p.sellingPrice * qty), color = Muted, fontSize = 10.sp) }
                        IconButton(onClick = { val nextQty = qty - 1; cart = if (nextQty <= 0.0) cart - id else cart + (id to nextQty) }) { Icon(Icons.Default.RemoveCircleOutline, "Decrease quantity") }
                        Text(qty.toString(), color = Ink, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                        IconButton(onClick = { cart = cart + (id to (qty + 1)) }) { Icon(Icons.Default.AddCircleOutline, "Increase quantity") }
                        IconButton(onClick = { cart = cart - id }) { Icon(Icons.Default.DeleteOutline, "Remove item", tint = Color(0xFFB42318)) }
                    }
                }
                HorizontalDivider(color = Line)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { Text("Total", color = Ink, fontWeight = FontWeight.Bold); Text(advancedMoney(w, total), color = Green, fontWeight = FontWeight.ExtraBold) }
                Button(
                    enabled = cart.isNotEmpty() && !busy,
                    onClick = { scope.launch {
                        busy = true; error = ""; notice = ""
                        try {
                            val slip = r.createPaymentSlip(w, cart.toList())
                            slips = listOf(slip) + slips; selected = slip; cart = emptyMap()
                            notice = "Payment slip created. Share the code with the payment counter."
                        } catch (e: Exception) { error = e.message ?: "Could not create payment slip." }
                        finally { busy = false }
                    } }, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = Green)
                ) { Text(if (busy) "Creating..." else "Create payment slip") }
            } }
        } else {
            item { AdvancedCard("Find payment slip", "Enter the code printed on the customer's payment slip.") {
                OutlinedTextField(code, { code = it.uppercase(); selected = null }, modifier = Modifier.fillMaxWidth(), label = { Text("Payment slip code") }, singleLine = true)
                Button(enabled = code.isNotBlank() && !busy, onClick = {
                    val found = slips.firstOrNull { it.code.equals(code.trim(), true) }
                    if (found == null) error = "No slip with that code was found. Refresh the list and try again."
                    else if (found.status != "pending") error = "This slip is already ${found.status}."
                    else if (found.expiresAt.isNotBlank() && runCatching { Instant.parse(found.expiresAt).isBefore(Instant.now()) }.getOrDefault(false)) error = "This payment slip has expired."
                    else { selected = found; error = "" }
                }, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = Green)) { Text("Find slip") }
                OutlinedButton(
                    onClick = {
                        GmsBarcodeScanning.getClient(context).startScan()
                            .addOnSuccessListener { barcode ->
                                val scanned = barcode.rawValue.orEmpty().trim()
                                code = scanned
                                val found = slips.firstOrNull { it.code.equals(scanned, true) }
                                if (found == null) error = "No payment slip matches the scanned code."
                                else if (found.status != "pending") error = "This slip is already ${found.status}."
                                else if (found.expiresAt.isNotBlank() && runCatching { Instant.parse(found.expiresAt).isBefore(Instant.now()) }.getOrDefault(false)) error = "This payment slip has expired."
                                else { selected = found; error = "" }
                            }
                            .addOnFailureListener { error = it.message ?: "Unable to scan the payment slip." }
                    },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Default.QrCodeScanner, null, tint = Green)
                    Spacer(Modifier.width(8.dp))
                    Text("Scan barcode / QR code", color = Green)
                }
            } }
            selected?.let { slip ->
                item { AdvancedCard("Confirm payment", "Slip code: ${slip.code}") {
                    Text("Total: ${advancedMoney(w, slip.total)}", color = Green, fontSize = 19.sp, fontWeight = FontWeight.ExtraBold)
                    Text("Created: ${advancedDate(slip.createdAt)}", color = Muted, fontSize = 10.sp)
                    var method by remember(slip.id) { mutableStateOf("cash") }
                    var expanded by remember { mutableStateOf(false) }
                    ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = !expanded }) {
                        OutlinedTextField(method, {}, readOnly = true, label = { Text("Payment method") }, trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded) }, modifier = Modifier.menuAnchor().fillMaxWidth())
                        ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                            listOf("cash", "transfer", "card", "other").forEach { option ->
                                DropdownMenuItem(text = { Text(option.replaceFirstChar { it.uppercase() }) }, onClick = { method = option; expanded = false })
                            }
                        }
                    }
                    Button(enabled = !busy, onClick = { scope.launch {
                        busy = true; error = ""; notice = ""
                        try {
                            r.payPaymentSlip(w, slip.code, method)
                            slips = r.loadPaymentSlips(w); selected = null; code = ""
                            notice = "Payment confirmed and sale recorded."
                        } catch (e: Exception) { error = e.message ?: "Payment could not be confirmed." }
                        finally { busy = false }
                    } }, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = Green)) { Text(if (busy) "Processing..." else "Confirm payment") }
                } }
            }
        }
        item { AdvancedCard("Recent payment slips", "${slips.count { it.status == "pending" }} pending slip(s).") {
            if (slips.isEmpty()) Text("No payment slips have been created yet.", color = Muted, fontSize = 11.sp)
            slips.take(30).forEach { slip ->
                Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) { Text(slip.code, color = Ink, fontWeight = FontWeight.Bold, fontSize = 12.sp); Text("${advancedDate(slip.createdAt)} · ${slip.status}", color = Muted, fontSize = 10.sp) }
                    Text(advancedMoney(w, slip.total), color = Green, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                }
                HorizontalDivider(color = Line)
            }
        } }
    }
}

private data class ChatLine(val fromUser: Boolean, val text: String)

@Composable
fun BusinessAssistantScreen(w: BusinessWorkspace, r: AuthRepository, m: Modifier = Modifier) {
    var dashboard by remember { mutableStateOf<DashboardSnapshot?>(null) }
    var products by remember { mutableStateOf(emptyList<InventoryProduct>()) }
    var debts by remember { mutableStateOf(emptyList<DebtRow>()) }
    var expenses by remember { mutableStateOf(emptyList<ExpenseRecord>()) }
    var analysis by remember { mutableStateOf<ProductAnalysisSnapshot?>(null) }
    var messages by remember { mutableStateOf(emptyList<ChatLine>()) }
    var input by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(true) }
    var sending by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    LaunchedEffect(w.id) {
        try {
            val saved = org.json.JSONArray(r.loadAssistantHistory(w.id))
            messages = (0 until saved.length()).mapNotNull { i ->
                saved.optJSONObject(i)?.let { ChatLine(it.optBoolean("fromUser"), it.optString("text")) }
            }.takeLast(30)
            dashboard = r.loadDashboard(w)
            products = r.loadProducts(w)
            debts = r.loadDebts(w)
            expenses = r.loadExpenses(w)
            analysis = r.loadProductAnalysis(w)
        } catch (e: Exception) { error = e.message ?: "Business insights could not be loaded." }
        finally { loading = false }
    }
    LaunchedEffect(messages, w.id) {
        val saved = org.json.JSONArray()
        messages.takeLast(30).forEach { line ->
            saved.put(org.json.JSONObject().put("fromUser", line.fromUser).put("text", line.text))
        }
        r.saveAssistantHistory(w.id, saved.toString())
    }
    fun answer(question: String): String {
        val q = question.lowercase(Locale.ROOT)
        val d = dashboard ?: return "I could not load your latest business records. Please refresh and try again."
        val completedSales = analysis?.sales.orEmpty().filter { it.status == "completed" }
        val completedIds = completedSales.map { it.id }.toSet()
        val soldItems = analysis?.items.orEmpty().filter { it.saleId in completedIds }
        val salesTotal = completedSales.sumOf { it.total }
        val zone = ZoneId.of("Africa/Lagos")
        val today = LocalDate.now(zone)
        val monthStart = today.withDayOfMonth(1)
        val previousStart = monthStart.minusMonths(1)
        fun saleDay(sale: ProductAnalysisSale) = runCatching { Instant.parse(sale.soldAt).atZone(zone).toLocalDate() }.getOrNull()
        val thisMonthRows = completedSales.filter { saleDay(it)?.let { day -> !day.isBefore(monthStart) } == true }
        val lastMonthRows = completedSales.filter { saleDay(it)?.let { day -> !day.isBefore(previousStart) && day.isBefore(monthStart) } == true }
        val thisMonthTotal = thisMonthRows.sumOf { it.total }
        val lastMonthTotal = lastMonthRows.sumOf { it.total }
        val ranked = soldItems.groupBy { it.productId ?: "" }.map { (id, lines) ->
            val product = products.firstOrNull { it.id == id }
            Triple(product?.name ?: "Unknown product", lines.sumOf { it.quantity }, lines.sumOf { it.lineTotal })
        }.sortedByDescending { it.second }
        val noSales = products.filter { p -> soldItems.none { it.productId == p.id } }
        val debtTotal = debts.sumOf { it.balance }
        val expenseTotal = expenses.sumOf { it.amount }
        val cogs = soldItems.sumOf { it.quantity * it.unitCost }
        val gross = salesTotal - cogs
        val operating = gross - expenseTotal
        val canSeeFinance = w.role in listOf("owner", "manager")
        return when {
            listOf("debt", "owe", "customer balance", "outstanding", "receivable").any { it in q } ->
                if (debts.isEmpty()) "There are no open or partially paid customer debt accounts recorded right now."
                else "You have ${debts.size} open or partially paid customer debt account(s), with a combined outstanding balance of ${advancedMoney(w, debtTotal)}. Review older balances and record each repayment when received."
            listOf("profit", "margin", "loss").any { it in q } ->
                if (!canSeeFinance) "Profit and expense summaries are restricted to business owners and managers."
                else "Across the available product sales records, estimated sales revenue is ${advancedMoney(w, salesTotal)}, estimated cost of goods sold is ${advancedMoney(w, cogs)}, and gross profit is ${advancedMoney(w, gross)}. Recorded expenses total ${advancedMoney(w, expenseTotal)}, giving estimated operating profit of ${advancedMoney(w, operating)}. These are estimates based on available records, not audited accounts."
            listOf("expense", "spending", "cost").any { it in q } ->
                if (!canSeeFinance) "Expense summaries are restricted to business owners and managers."
                else if (expenses.isEmpty()) "No business expenses have been recorded in the available expense history."
                else "Recorded expenses total ${advancedMoney(w, expenseTotal)} across ${expenses.size} entries. Check the expense report for the dates and categories before making cost decisions."
            listOf("fewest", "least", "slow", "not selling", "zero sales").any { it in q } ->
                "Products with no matching completed sale-item records in the available analysis period: " +
                    (noSales.take(8).joinToString { it.name }.ifBlank { "none" }) +
                    (if (ranked.isEmpty()) ". No completed product sales were found." else ". Lowest recorded sellers: " + ranked.takeLast(5).reversed().joinToString { "${it.first} (${it.second.toLong()} units)" } + ".")
            listOf("best", "top", "popular", "selling product", "highest").any { it in q } ->
                if (ranked.isEmpty()) "There are no completed product sale records to rank yet."
                else "Your leading products by units sold are: " + ranked.take(5).joinToString { "${it.first} — ${it.second.toLong()} unit(s), ${advancedMoney(w, it.third)} recorded sales" } + "."
            listOf("low stock", "stock", "inventory", "reorder").any { it in q } ->
                if (d.lowStock.isEmpty()) "There are no products currently at or below their low-stock thresholds."
                else "Products at or below their low-stock thresholds: " + d.lowStock.take(10).joinToString { "${it.first} (${it.second})" } + "."
            listOf("sales", "revenue", "income", "turnover").any { it in q } -> {
                val change = if (lastMonthTotal == 0.0) "not comparable because there were no completed sales last month" else {
                    val pct = ((thisMonthTotal - lastMonthTotal) / kotlin.math.abs(lastMonthTotal)) * 100.0
                    (if (pct >= 0) "+" else "") + String.format(Locale.ROOT, "%.1f%%", pct)
                }
                if (q.contains("last month") && !q.contains("compare")) "Last month, completed sales totalled ${advancedMoney(w, lastMonthTotal)} across ${lastMonthRows.size} sale(s). This month so far: ${advancedMoney(w, thisMonthTotal)} across ${thisMonthRows.size} sale(s)."
                else "Sales today are ${advancedMoney(w, d.todaySales)} from ${d.todayCount} completed sale(s). This month so far: ${advancedMoney(w, thisMonthTotal)} from ${thisMonthRows.size} completed sale(s). Last month: ${advancedMoney(w, lastMonthTotal)} from ${lastMonthRows.size} sale(s). Month-on-month sales-value change: $change."
            }
            listOf("how many product", "product count", "number of product").any { it in q } ->
                "You currently have ${d.productCount} active product(s) in your business workspace."
            listOf("improve", "recommend", "advice", "focus", "grow").any { it in q } -> {
                val tips = mutableListOf<String>()
                if (d.lowStock.isNotEmpty()) tips += "Review replenishment for ${d.lowStock.size} low-stock product(s)."
                if (noSales.isNotEmpty()) tips += "Check the visibility, pricing and demand for ${noSales.size} active product(s) with no matching sales."
                if (debts.isNotEmpty()) tips += "Follow up on ${debts.size} outstanding customer account(s), totalling ${advancedMoney(w, debtTotal)}."
                if (ranked.isNotEmpty()) tips += "Keep reliable stock of ${ranked.take(2).joinToString { it.first }}, currently leading by units sold."
                if (canSeeFinance && expenses.isNotEmpty()) tips += "Review recorded expenses against sales and gross profit."
                if (tips.isEmpty()) tips += "Continue recording sales and expenses consistently so future insights can use reliable records."
                "Practical areas to review for ${w.name}: " + tips.joinToString(" ") + " These suggestions are based on recorded workspace activity."
            }
            else -> "I can analyse your sales, product performance, low stock, outstanding customer debts, and (for owners and managers) expenses and estimated profit. Try: “How are my sales performing?”, “Which products sell best?”, “Which products have the fewest sales?”, or “Summarise outstanding debts.”"
        }
    }
    Column(m.fillMaxSize().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                AdvancedHeading("BizManager AI", "Business insights based on your latest recorded activity.")
            }
            TextButton(onClick = { messages = emptyList() }, enabled = messages.isNotEmpty() && !sending) { Text("Clear chat") }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("Sales this month?", "Best-selling products?", "Outstanding debts?", "How can I improve?").forEach { suggestion ->
                SuggestionChip(onClick = { input = suggestion }, label = { Text(suggestion, fontSize = 9.sp) })
            }
        }
        Card(Modifier.weight(1f).fillMaxWidth(), shape = RoundedCornerShape(18.dp), colors = CardDefaults.cardColors(containerColor = Color.White), border = BorderStroke(1.dp, Line)) {
            LazyColumn(Modifier.fillMaxSize().padding(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (messages.isEmpty()) item {
                    Text("Welcome to your business assistant", color = Ink, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    Text("Ask about sales trends, product performance, debts, expenses or profit. Up to 30 recent messages are saved securely on this device to support follow-up questions.", color = Muted, fontSize = 11.sp)
                }
                items(messages) { line ->
                    Column(Modifier.fillMaxWidth(), horizontalAlignment = if (line.fromUser) Alignment.End else Alignment.Start) {
                        Text(if (line.fromUser) "You" else "BizManager AI", color = Green, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                        Text(line.text, color = Ink, fontSize = 12.sp, modifier = Modifier.fillMaxWidth(0.92f).background(if (line.fromUser) Mint else Canvas, RoundedCornerShape(12.dp)).padding(11.dp))
                    }
                }
                if (loading || sending) item { LinearProgressIndicator(Modifier.fillMaxWidth(), color = Green) }
                if (error.isNotBlank()) item { Text(error, color = Color(0xFFB42318), fontSize = 10.sp) }
            }
        }
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
            OutlinedTextField(input, { input = it.take(1200) }, modifier = Modifier.weight(1f), placeholder = { Text("Ask about your business...") }, maxLines = 3, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Text))
            IconButton(enabled = input.isNotBlank() && !loading && !sending, onClick = {
                val question = input.trim()
                val previous = messages.takeLast(12).lastOrNull { it.fromUser }?.text
                messages = messages + ChatLine(true, question)
                input = ""
                sending = true
                scope.launch {
                    val interpreted = if (question.split(Regex("\\s+")).size <= 4 && previous != null &&
                        question.lowercase(Locale.ROOT).matches(Regex("(?i)(and|also|why|how|more|that|those|them|it|last month|this month).*"))) "$previous. Follow-up: $question" else question
                    val reply = answer(interpreted)
                    messages = (messages + ChatLine(false, reply)).takeLast(30)
                    sending = false
                }
            }) { Icon(Icons.Default.Send, "Send question", tint = Green) }
        }
        Text("Figures are estimates from available records. Verify important totals in Financial reports.", color = Muted, fontSize = 9.sp)
    }
}
