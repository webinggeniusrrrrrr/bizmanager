package com.erocore.bizmanager

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import androidx.compose.ui.platform.LocalContext
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning

val Green = Color(0xFF087A50)
val DeepGreen = Color(0xFF075C3E)
val Ink = Color(0xFF17251F)
val Muted = Color(0xFF78857E)
val Canvas = Color(0xFFF6F8F6)
val Line = Color(0xFFE8EEE9)
val Mint = Color(0xFFEAF5EF)

private data class Page(val name: String, val detail: String, val icon: ImageVector)
private val pages = listOf(
    Page("Overview", "Business dashboard", Icons.Default.Home),
    Page("Products & inventory", "Stock, prices and products", Icons.Default.Inventory2),
    Page("Sales & checkout", "Create and complete sales", Icons.Default.PointOfSale),
    Page("Transactions & receipts", "Search sales and reprint receipts", Icons.Default.ReceiptLong),
    Page("Customers & debts", "Contacts and repayments", Icons.Default.PeopleAlt),
    Page("Expenses", "Business operating costs", Icons.Default.Payments),
    Page("Financial reports", "Sales, costs and profit", Icons.Default.Assessment),
    Page("Staff management", "Team roles and invitations", Icons.Default.Groups),
    Page("Staff activity history", "Track workspace changes", Icons.Default.History),
    Page("Payment slips", "Create and collect barcode slips", Icons.Default.ReceiptLong),
    Page("Product analysis", "Product sales performance", Icons.Default.Assessment),
    Page("AI Assistant", "Business insights and answers", Icons.Default.Lightbulb),
    Page("Subscription", "Trial and billing dates", Icons.Default.CreditCard),
    Page("Business settings", "Profile and receipt preferences", Icons.Default.Settings)
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.navigationBarColor = Green.toArgb()
        window.isNavigationBarContrastEnforced = false
        window.statusBarColor = Color.White.toArgb()
        window.decorView.systemUiVisibility = android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
        setContent { BizManagerApp(AuthRepository(applicationContext)) }
    }
}

@Composable
private fun BizManagerApp(repository: AuthRepository) {
    var loading by remember { mutableStateOf(true) }
    var signedIn by remember { mutableStateOf(false) }
    var workspace by remember { mutableStateOf<BusinessWorkspace?>(null) }
    var workspaceAccess by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) {
        try {
            val restored = repository.restoreSession()
            if (restored) {
                workspace = repository.loadWorkspace()
                workspaceAccess = workspace?.let { repository.hasWorkspaceAccess(it) } ?: false
                signedIn = true
            }
        } catch (_: Exception) {
            signedIn = false
        } finally {
            loading = false
        }
    }

    MaterialTheme(
        colorScheme = lightColorScheme(primary = Green, secondary = DeepGreen, background = Canvas, surface = Color.White, onSurface = Ink),
        shapes = Shapes(small = RoundedCornerShape(12.dp), medium = RoundedCornerShape(18.dp), large = RoundedCornerShape(26.dp))
    ) {
        when {
            loading -> Box(Modifier.fillMaxSize().background(Canvas), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = Green)
            }
            !signedIn -> AuthScreen(
                onSubmit = { email, password, createAccount ->
                    try {
                        val result = if (createAccount) repository.signUp(email, password) else repository.signIn(email, password)
                        if (result.needsConfirmation) {
                            result.message
                        } else {
                            val loadedWorkspace = repository.loadWorkspace()
                            workspace = loadedWorkspace
                            workspaceAccess = loadedWorkspace?.let { repository.hasWorkspaceAccess(it) } ?: false
                            signedIn = true
                            result.message
                        }
                    } catch (error: Exception) {
                        "ERROR: " + (error.message ?: "Unable to sign in. Please try again.")
                    }
                },
                onForgotPassword = { email ->
                    try {
                        repository.sendPasswordReset(email)
                        "If an account exists for this email, a password reset link has been sent."
                    } catch (error: Exception) {
                        "ERROR: " + (error.message ?: "Unable to send reset email.")
                    }
                }
            )
            workspace == null -> NoBusinessScreen(
                onSignOut = {
                    scope.launch { repository.signOut(); signedIn = false; workspace = null }
                }
            )
            !workspaceAccess -> SubscriptionGateScreen(workspace!!, repository, onSignOut = {
                scope.launch { repository.signOut(); signedIn = false; workspace = null; workspaceAccess = false }
            })
            else -> WorkspaceApp(workspace!!, repository, onSignOut = {
                scope.launch { repository.signOut(); signedIn = false; workspace = null }
            })
        }
    }
}

@Composable
private fun SubscriptionGateScreen(workspace: BusinessWorkspace, repository: AuthRepository, onSignOut: () -> Unit) {
    val context = LocalContext.current
    var details by remember { mutableStateOf<org.json.JSONObject?>(null) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf("") }
    LaunchedEffect(workspace.id) {
        try { details = repository.loadSubscription(workspace) }
        catch (e: Exception) { error = e.message ?: "Subscription status could not be checked." }
        finally { loading = false }
    }
    val trialEnd = details?.optString("trial_ends_at")
    val paidEnd = details?.optString("current_period_end")
    Column(
        Modifier.fillMaxSize().background(Canvas).verticalScroll(rememberScrollState()).padding(22.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Icon(Icons.Default.Lock, null, tint = Green, modifier = Modifier.size(48.dp))
        Spacer(Modifier.height(16.dp))
        Text("Subscription required", color = Ink, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold)
        Text("Your BizManager workspace is currently paused because its free trial or paid subscription has expired.", color = Muted, fontSize = 13.sp)
        Spacer(Modifier.height(18.dp))
        Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(18.dp)) {
            Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
                Text("One plan · ₦15,000 / 30 days", color = DeepGreen, fontSize = 19.sp, fontWeight = FontWeight.Bold)
                Text("New business workspaces receive one 7-day free trial. A successful payment restores access for 30 days.", color = Muted, fontSize = 12.sp)
                DateLine("Free trial expires", advancedDate(trialEnd))
                DateLine("Paid subscription expires", advancedDate(paidEnd))
                if (loading) LinearProgressIndicator(Modifier.fillMaxWidth(), color = Green)
                if (error.isNotBlank()) Text(error, color = Color(0xFFB42318), fontSize = 11.sp)
                Button(
                    onClick = { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://bizmanager-two.vercel.app/subscription"))) },
                    enabled = workspace.role == "owner" && !loading,
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(containerColor = Green)
                ) { Text(if (workspace.role == "owner") "Renew subscription" else "Only the business owner can renew") }
            }
        }
        Spacer(Modifier.height(12.dp))
        TextButton(onClick = onSignOut) { Text("Sign out") }
    }
}

@Composable
private fun AuthScreen(onSubmit: suspend (String, String, Boolean) -> String) {
    var createAccount by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var message by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()

    Box(Modifier.fillMaxSize().background(Canvas), contentAlignment = Alignment.Center) {
        Column(
            Modifier.fillMaxWidth().padding(22.dp).background(Color.White, RoundedCornerShape(18.dp)).padding(22.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(42.dp).background(Green, RoundedCornerShape(12.dp)), contentAlignment = Alignment.Center) {
                    Text("B", color = Color.White, fontSize = 25.sp, fontWeight = FontWeight.ExtraBold)
                }
                Spacer(Modifier.width(11.dp))
                Column {
                    Text("BizManager", color = Ink, fontSize = 19.sp, fontWeight = FontWeight.ExtraBold)
                    Text("EROCORE TECHNOLOGIES", color = Muted, fontSize = 9.sp, letterSpacing = 1.sp)
                }
            }
            Spacer(Modifier.height(10.dp))
            Text("YOUR BUSINESS, IN CONTROL", color = Green, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            Text(if (createAccount) "Create your account" else "Welcome back", color = Ink, fontSize = 25.sp, fontWeight = FontWeight.ExtraBold)
            Text(if (createAccount) "Start managing your business with BizManager." else "Sign in to continue to your business workspace.", color = Muted, fontSize = 12.sp)
            OutlinedTextField(
                value = email, onValueChange = { email = it; error = ""; message = "" },
                label = { Text("Email address") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email)
            )
            OutlinedTextField(
                value = password, onValueChange = { password = it; error = ""; message = "" },
                label = { Text("Password") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password)
            )
            if (error.isNotBlank()) Text(error, color = Color(0xFFB42318), fontSize = 11.sp)
            if (message.isNotBlank()) Text(message, color = Green, fontSize = 11.sp)
            Button(
                onClick = {
                    busy = true
                    error = ""
                    message = ""
                    scope.launch {
                        val result = onSubmit(email.trim(), password, createAccount)
                        if (result.startsWith("ERROR:")) error = result.removePrefix("ERROR:").trim()
                        else message = result
                        busy = false
                    }
                },
                enabled = !busy && email.contains("@") && password.length >= 8,
                modifier = Modifier.fillMaxWidth().height(48.dp),
                shape = RoundedCornerShape(10.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Green)
            ) {
                if (busy) CircularProgressIndicator(color = Color.White, modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                else Text(if (createAccount) "Create account" else "Sign in", fontWeight = FontWeight.Bold)
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
                Text(if (createAccount) "Already have an account? " else "New to BizManager? ", color = Muted, fontSize = 11.sp)
                Text(if (createAccount) "Sign in" else "Create an account", color = Green, fontSize = 11.sp, fontWeight = FontWeight.Bold,
                    modifier = Modifier.clickable { createAccount = !createAccount; error = ""; message = "" })
            }
            Text("Keep your sign-in details private and secure.", color = Muted, fontSize = 9.sp, modifier = Modifier.align(Alignment.CenterHorizontally))
        }
    }
}

@Composable
private fun NoBusinessScreen(onSignOut: () -> Unit) {
    Box(Modifier.fillMaxSize().background(Canvas), contentAlignment = Alignment.Center) {
        Column(Modifier.padding(24.dp).background(Color.White, RoundedCornerShape(16.dp)).padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Icon(Icons.Default.Storefront, null, tint = Green, modifier = Modifier.size(38.dp))
            Spacer(Modifier.height(12.dp))
            Text("No business workspace yet", color = Ink, fontSize = 18.sp, fontWeight = FontWeight.Bold)
            Text("This account is signed in, but it is not linked to a business. Create or join a workspace from the BizManager website for now.", color = Muted, fontSize = 12.sp)
            Spacer(Modifier.height(14.dp))
            Button(onClick = onSignOut, colors = ButtonDefaults.buttonColors(containerColor = Green)) { Text("Sign out") }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun WorkspaceApp(workspace: BusinessWorkspace, repository: AuthRepository, onSignOut: () -> Unit) {
    var selected by remember { mutableStateOf("Overview") }
    val drawer = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    ModalNavigationDrawer(
        drawerState = drawer,
        drawerContent = {
            ModalDrawerSheet(drawerContainerColor = Color.White) {
                Column(Modifier.fillMaxWidth().padding(18.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        androidx.compose.foundation.Image(
                            painter = painterResource(id = R.drawable.bizmanager_mark),
                            contentDescription = "BizManager logo",
                            modifier = Modifier.size(44.dp)
                        )
                        Spacer(Modifier.width(10.dp))
                        Column {
                            Text("BizManager", color = Ink, fontWeight = FontWeight.ExtraBold, fontSize = 17.sp)
                            Text(workspace.name.uppercase(), color = Muted, fontSize = 9.sp, letterSpacing = 1.sp, maxLines = 1)
                        }
                    }
                    Spacer(Modifier.height(25.dp))
                    Text("WORKSPACE MENU", color = Green, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.2.sp)
                    Text("Everything in one place", color = Ink, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                    Text("Choose a tool to manage your business.", color = Muted, fontSize = 12.sp)
                    Spacer(Modifier.height(14.dp))
                }
                pages.forEach { page ->
                    NavigationDrawerItem(
                        label = { Column { Text(page.name, fontSize = 12.sp, fontWeight = FontWeight.SemiBold); Text(page.detail, fontSize = 9.sp, color = Muted) } },
                        selected = selected == page.name,
                        onClick = { selected = page.name; scope.launch { drawer.close() } },
                        icon = { Icon(page.icon, null, tint = if (selected == page.name) Green else Muted) },
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 2.dp),
                        shape = RoundedCornerShape(9.dp),
                        colors = NavigationDrawerItemDefaults.colors(selectedContainerColor = Mint, selectedTextColor = Green, unselectedTextColor = Ink)
                    )
                }
                Spacer(Modifier.weight(1f))
                TextButton(onClick = onSignOut, modifier = Modifier.padding(12.dp)) { Icon(Icons.Default.Logout, null); Spacer(Modifier.width(8.dp)); Text("Sign out") }
            }
        }
    ) {
        Scaffold(
            containerColor = Canvas,
            topBar = {
                CenterAlignedTopAppBar(
                    title = { Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(if (selected == "Overview") "BizManager" else selected, color = Ink, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                        if (selected == "Overview") Text(workspace.name, color = Muted, fontSize = 9.sp)
                    } },
                    navigationIcon = { IconButton(onClick = { scope.launch { drawer.open() } }) { Icon(Icons.Default.Menu, "Open menu", tint = Ink) } },
                    actions = { IconButton(onClick = onSignOut) { Icon(Icons.Default.Logout, "Sign out", tint = Muted) } },
                    colors = TopAppBarDefaults.centerAlignedTopAppBarColors(containerColor = Color.White)
                )
            }
        ) { padding ->
            when (selected) {
                "Overview" -> Dashboard(workspace, repository, Modifier.padding(padding))
                "Products & inventory" -> InventoryScreen(workspace, repository, Modifier.padding(padding))
                "Sales & checkout" -> SalesCheckoutScreen(workspace, repository, Modifier.padding(padding))
                "Transactions & receipts" -> TransactionsScreen(workspace, repository, Modifier.padding(padding))
                "Customers & debts" -> CustomersScreen(workspace, repository, Modifier.padding(padding))
                "Expenses" -> ExpensesScreen(workspace, repository, Modifier.padding(padding))
                "Financial reports" -> ReportsScreen(workspace, repository, Modifier.padding(padding))
                "Staff management" -> StaffScreen(workspace, repository, Modifier.padding(padding))
                "Staff activity history" -> ActivityScreen(workspace, repository, Modifier.padding(padding))
                "Payment slips" -> PaymentSlipsScreen(workspace, repository, Modifier.padding(padding))
                "Product analysis" -> ProductAnalysisScreen(workspace, repository, Modifier.padding(padding))
                "AI Assistant" -> BusinessAssistantScreen(workspace, repository, Modifier.padding(padding))
                "Subscription" -> SubscriptionScreen(workspace, repository, Modifier.padding(padding))
                "Business settings" -> BusinessSettingsScreen(workspace, repository, Modifier.padding(padding))
                else -> Dashboard(workspace, repository, Modifier.padding(padding))
            }
        }
    }
}


@Composable
private fun Dashboard(workspace: BusinessWorkspace, repository: AuthRepository, modifier: Modifier = Modifier) {
    var snapshot by remember { mutableStateOf<DashboardSnapshot?>(null) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    fun reload() { scope.launch { loading=true; error=""; try { snapshot=repository.loadDashboard(workspace) } catch(e:Exception) { error=e.message ?: "Dashboard data could not be loaded." } finally { loading=false } } }
    LaunchedEffect(workspace.id) { reload() }
    val fmt = remember(workspace.currencyCode) { java.text.NumberFormat.getCurrencyInstance(java.util.Locale("en","NG")).apply { currency=java.util.Currency.getInstance(workspace.currencyCode); maximumFractionDigits=2 } }
    fun cash(v:Double)=fmt.format(v)
    LazyColumn(modifier.fillMaxSize(), contentPadding=PaddingValues(15.dp,22.dp,15.dp,30.dp), verticalArrangement=Arrangement.spacedBy(14.dp)) {
        item {
            Text("BUSINESS OVERVIEW",color=Green,fontSize=10.sp,fontWeight=FontWeight.Bold,letterSpacing=1.2.sp)
            Text("Good day, "+workspace.name,color=Ink,fontSize=23.sp,fontWeight=FontWeight.ExtraBold)
            Text("Here’s what’s happening in your business today.",color=Muted,fontSize=11.sp)
            Row(verticalAlignment=Alignment.CenterVertically) { Text("Workspace active",color=Green,fontSize=10.sp,fontWeight=FontWeight.SemiBold); Spacer(Modifier.weight(1f)); TextButton(onClick={reload()},enabled=!loading) { Icon(Icons.Default.Refresh,null); Text("Refresh") } }
        }
        if(loading && snapshot==null) item { Box(Modifier.fillMaxWidth().padding(24.dp),contentAlignment=Alignment.Center) { CircularProgressIndicator(color=Green) } }
        if(error.isNotBlank()) item { Text(error,Modifier.fillMaxWidth().background(Color(0xFFFFEEEE),RoundedCornerShape(9.dp)).padding(12.dp),color=Color(0xFFB42318),fontSize=11.sp) }
        snapshot?.let { x ->
            item { Column(verticalArrangement=Arrangement.spacedBy(9.dp)) {
                Row(horizontalArrangement=Arrangement.spacedBy(9.dp)) {
                    Metric("Sales today",cash(x.todaySales),"${x.todayCount} completed sales",Icons.Default.TrendingUp,Modifier.weight(1f))
                    if(workspace.role in listOf("owner","manager")) Metric("Expenses today",cash(x.todayExpenses),"Expenses recorded",Icons.Default.RemoveCircleOutline,Modifier.weight(1f))
                }
                Row(horizontalArrangement=Arrangement.spacedBy(9.dp)) {
                    Metric("Sales this month",cash(x.monthSales),"${x.monthCount} completed sales",Icons.Default.ShowChart,Modifier.weight(1f))
                    if(workspace.role in listOf("owner","manager")) Metric("Expenses this month",cash(x.monthExpenses),"Operating costs",Icons.Default.Payments,Modifier.weight(1f))
                }
                Row(horizontalArrangement=Arrangement.spacedBy(9.dp)) {
                    Metric("Outstanding debts",cash(x.debts),"Unpaid balances",Icons.Default.Schedule,Modifier.weight(1f))
                    Metric("Products in stock",x.productCount.toString(),"${x.lowStock.size} need restocking",Icons.Default.Inventory2,Modifier.weight(1f))
                }
            } }
            item { Panel("Recent sales","Your latest recorded transactions") {
                if(x.recent.isEmpty()) Empty("No sales recorded yet","Your latest sales will appear here.",Icons.Default.ReceiptLong)
                else x.recent.forEach { sale -> Row(Modifier.fillMaxWidth().padding(vertical=7.dp),verticalAlignment=Alignment.CenterVertically) {
                    Icon(Icons.Default.Receipt,null,tint=Green); Spacer(Modifier.width(9.dp))
                    Column(Modifier.weight(1f)) { Text("Receipt #"+sale.first,color=Ink,fontSize=11.sp,fontWeight=FontWeight.Bold); Text(sale.third,color=Muted,fontSize=9.sp) }
                    Text(cash(sale.second),color=Ink,fontSize=11.sp,fontWeight=FontWeight.Bold)
                }; HorizontalDivider(color=Line) }
            } }
            item { Panel("Stock watch","Products at or below their alert level") {
                if(x.lowStock.isEmpty()) Empty("Stock levels look good","No active products are below their alert level.",Icons.Default.CheckCircle)
                else x.lowStock.take(5).forEach { p -> Row(Modifier.fillMaxWidth().padding(vertical=7.dp),verticalAlignment=Alignment.CenterVertically) { Icon(Icons.Default.WarningAmber,null,tint=Color(0xFFD97706)); Spacer(Modifier.width(8.dp)); Text(p.first,Modifier.weight(1f),color=Ink,fontSize=11.sp,fontWeight=FontWeight.Bold); Text("${p.second} left",color=Color(0xFFB45309),fontSize=10.sp) } }
            } }
        }
    }
}

@Composable
private fun Metric(label: String, value: String, note: String, icon: ImageVector, modifier: Modifier = Modifier) {
    Card(modifier, shape = RoundedCornerShape(11.dp), colors = CardDefaults.cardColors(containerColor = Color.White), border = BorderStroke(1.dp, Line)) {
        Column(Modifier.fillMaxWidth().padding(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) { Text(label, color = Muted, fontSize = 9.sp, modifier = Modifier.weight(1f)); Icon(icon, null, tint = Green, modifier = Modifier.size(16.dp)) }
            Spacer(Modifier.height(12.dp)); Text(value, color = Ink, fontSize = 18.sp, fontWeight = FontWeight.ExtraBold)
            Text(note, color = Muted, fontSize = 8.sp)
        }
    }
}

@Composable
fun Panel(title: String, subtitle: String, body: @Composable ColumnScope.() -> Unit) {
    Card(
        shape = RoundedCornerShape(22.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = BorderStroke(1.dp, Color(0xFFE5EEE8)),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 18.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(4.dp, 25.dp).background(Green, RoundedCornerShape(8.dp)))
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(title, color = Ink, fontSize = 16.sp, fontWeight = FontWeight.Bold, letterSpacing = (-.2).sp)
                    if (subtitle.isNotBlank()) Text(subtitle, color = Muted, fontSize = 11.sp, lineHeight = 15.sp)
                }
            }
            Spacer(Modifier.height(17.dp))
            body()
        }
    }
}

@Composable
fun Empty(title: String, subtitle: String, icon: ImageVector) {
    Column(Modifier.fillMaxWidth().padding(vertical = 12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Icon(icon, null, tint = Green, modifier = Modifier.size(25.dp)); Spacer(Modifier.height(6.dp))
        Text(title, color = Ink, fontSize = 11.sp, fontWeight = FontWeight.Bold); Text(subtitle, color = Muted, fontSize = 9.sp)
    }
}


@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun InventoryScreen(workspace: BusinessWorkspace, repository: AuthRepository, modifier: Modifier = Modifier) {
    val canManage = workspace.role == "owner" || workspace.role == "manager"
    var products by remember { mutableStateOf<List<InventoryProduct>>(emptyList()) }
    var search by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(true) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var message by remember { mutableStateOf("") }
    var showAdd by remember { mutableStateOf(false) }
    var name by remember { mutableStateOf("") }
    var sku by remember { mutableStateOf("") }
    var unit by remember { mutableStateOf("unit") }
    var cost by remember { mutableStateOf("0") }
    var price by remember { mutableStateOf("0") }
    var stock by remember { mutableStateOf("0") }
    var threshold by remember { mutableStateOf("5") }
    var selectedProduct by remember { mutableStateOf("") }
    var change by remember { mutableStateOf("") }
    var reason by remember { mutableStateOf("purchase") }
    var note by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    fun reload() { scope.launch { loading=true; error=""; try { products=repository.loadProducts(workspace) } catch(e:Exception) { error=e.message ?: "Unable to load products." } finally { loading=false } } }
    LaunchedEffect(workspace.id) { reload() }
    val filtered = products.filter { it.name.contains(search,true) || it.sku.contains(search,true) }
    val active = products.count { it.active }
    val low = products.count { it.active && it.stock <= it.threshold }
    val currency = remember(workspace.currencyCode) { java.text.NumberFormat.getCurrencyInstance(java.util.Locale("en","NG")).apply { this.currency=java.util.Currency.getInstance(workspace.currencyCode); maximumFractionDigits=2 } }
    fun cash(v:Double)=currency.format(v)
    LazyColumn(modifier.fillMaxSize(),contentPadding=PaddingValues(15.dp,20.dp,15.dp,32.dp),verticalArrangement=Arrangement.spacedBy(12.dp)) {
        item {
            Text("INVENTORY MANAGEMENT",color=Green,fontSize=10.sp,fontWeight=FontWeight.Bold,letterSpacing=1.2.sp)
            Text("Products & inventory",color=Ink,fontSize=23.sp,fontWeight=FontWeight.ExtraBold)
            Text("Keep your product list, prices and stock levels up to date.",color=Muted,fontSize=11.sp)
            if(canManage) { Spacer(Modifier.height(8.dp)); Button(onClick={showAdd=!showAdd},colors=ButtonDefaults.buttonColors(containerColor=Green),shape=RoundedCornerShape(9.dp)) { Icon(if(showAdd) Icons.Default.Close else Icons.Default.Add,null); Text(if(showAdd) "Close form" else "Add product") } }
        }
        item { Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
            InventoryStat("All products",products.size.toString(),Modifier.weight(1f))
            InventoryStat("Active products",active.toString(),Modifier.weight(1f))
            InventoryStat("Low stock",low.toString(),Modifier.weight(1f),low>0)
        } }
        if(error.isNotBlank()) item { Text(error,Modifier.fillMaxWidth().background(Color(0xFFFFEEEE),RoundedCornerShape(8.dp)).padding(12.dp),color=Color(0xFFB42318),fontSize=11.sp) }
        if(message.isNotBlank()) item { Text(message,Modifier.fillMaxWidth().background(Mint,RoundedCornerShape(8.dp)).padding(12.dp),color=Green,fontSize=11.sp) }
        if(showAdd && canManage) item {
            Panel("Add a product","New inventory item") {
                OutlinedTextField(name,{name=it},label={Text("Product name")},singleLine=true,modifier=Modifier.fillMaxWidth())
                OutlinedTextField(sku,{sku=it},label={Text("SKU (optional)")},singleLine=true,modifier=Modifier.fillMaxWidth())
                OutlinedTextField(unit,{unit=it},label={Text("Unit (unit, pack, bottle...)")},singleLine=true,modifier=Modifier.fillMaxWidth())
                Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(cost,{cost=it},label={Text("Cost price")},keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal),modifier=Modifier.weight(1f))
                    OutlinedTextField(price,{price=it},label={Text("Selling price")},keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal),modifier=Modifier.weight(1f))
                }
                Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(stock,{stock=it},label={Text("Opening stock")},keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal),modifier=Modifier.weight(1f))
                    OutlinedTextField(threshold,{threshold=it},label={Text("Low-stock alert")},keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal),modifier=Modifier.weight(1f))
                }
                Button(onClick={
                    val nums=listOf(cost,price,stock,threshold).map { it.toDoubleOrNull() }
                    if(name.isBlank() || nums.any { it==null || it<0 } || unit.isBlank()) { error="Enter a product name, unit and valid non-negative numbers."; return@Button }
                    scope.launch { busy=true; error=""; message=""; try { repository.createProduct(workspace,name.trim(),sku.trim(),unit.trim(),nums[0]!!,nums[1]!!,nums[2]!!,nums[3]!!); message="Product added and opening stock recorded."; name="";sku="";unit="unit";cost="0";price="0";stock="0";threshold="5";showAdd=false;reload() } catch(e:Exception) { error=e.message ?: "Unable to save product." } finally { busy=false } }
                },enabled=!busy,modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Green)) { Text(if(busy) "Saving..." else "Save product") }
            }
        }
        if(canManage) item {
            Panel("Adjust stock","Every adjustment is recorded") {
                var expanded by remember { mutableStateOf(false) }
                ExposedDropdownMenuBox(expanded=expanded,onExpandedChange={expanded=!expanded}) {
                    OutlinedTextField(value=products.firstOrNull { it.id==selectedProduct }?.let { it.name+" · "+it.stock+" "+it.unit } ?: "Select product",onValueChange={},readOnly=true,label={Text("Product")},trailingIcon={ExposedDropdownMenuDefaults.TrailingIcon(expanded)},modifier=Modifier.menuAnchor().fillMaxWidth())
                    ExposedDropdownMenu(expanded=expanded,onDismissRequest={expanded=false}) {
                        products.filter { it.active }.forEach { p -> DropdownMenuItem(text={Text(p.name+" · "+p.stock+" "+p.unit)},onClick={selectedProduct=p.id;expanded=false}) }
                    }
                }
                OutlinedTextField(change,{change=it},label={Text("Stock change (+10 to add, -2 to remove)")},keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal),modifier=Modifier.fillMaxWidth())
                var reasonExpanded by remember { mutableStateOf(false) }
                ExposedDropdownMenuBox(expanded=reasonExpanded,onExpandedChange={reasonExpanded=!reasonExpanded}) {
                    OutlinedTextField(value=when(reason){"purchase"->"New stock / purchase";"return"->"Customer return";"adjustment"->"Stock correction";else->"Damaged / lost"},onValueChange={},readOnly=true,label={Text("Reason")},trailingIcon={ExposedDropdownMenuDefaults.TrailingIcon(reasonExpanded)},modifier=Modifier.menuAnchor().fillMaxWidth())
                    ExposedDropdownMenu(expanded=reasonExpanded,onDismissRequest={reasonExpanded=false}) {
                        listOf("purchase" to "New stock / purchase","return" to "Customer return","adjustment" to "Stock correction","damage" to "Damaged / lost").forEach { (v,l)-> DropdownMenuItem(text={Text(l)},onClick={reason=v;reasonExpanded=false}) }
                    }
                }
                OutlinedTextField(note,{note=it},label={Text("Note (optional)")},modifier=Modifier.fillMaxWidth())
                Button(onClick={
                    val qty=change.toDoubleOrNull()
                    if(selectedProduct.isBlank() || qty==null || qty==0.0) { error="Choose a product and enter a non-zero stock change."; return@Button }
                    scope.launch { busy=true;error="";message="";try { repository.adjustStock(workspace,selectedProduct,qty,reason,note);message="Stock updated and movement recorded.";change="";note="";reload() } catch(e:Exception) {error=e.message ?: "Unable to update stock."} finally {busy=false} }
                },enabled=!busy,modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Green)) { Text(if(busy) "Updating..." else "Update stock") }
            }
        }
        item { OutlinedTextField(search,{search=it},modifier=Modifier.fillMaxWidth(),singleLine=true,label={Text("Search products by name or SKU")},leadingIcon={Icon(Icons.Default.Search,null)}) }
        item { Panel("Product list","Prices and current stock quantities") {
            if(loading) Box(Modifier.fillMaxWidth().padding(20.dp),contentAlignment=Alignment.Center) { CircularProgressIndicator(color=Green) }
            else if(filtered.isEmpty()) Empty(if(products.isEmpty()) "No products yet" else "No matching products",if(products.isEmpty()) "Add your first product to start tracking inventory." else "Try another product name or SKU.",Icons.Default.Inventory2)
            else filtered.forEach { p ->
                Column(Modifier.fillMaxWidth().padding(vertical=9.dp)) {
                    Row(verticalAlignment=Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) { Text(p.name,color=Ink,fontSize=12.sp,fontWeight=FontWeight.Bold); Text(if(p.sku.isBlank()) "No SKU" else p.sku,color=Muted,fontSize=9.sp) }
                        val status=if(!p.active) "Archived" else if(p.stock<=p.threshold) "Low stock" else "In stock"
                        Text(status,color=if(!p.active) Muted else if(p.stock<=p.threshold) Color(0xFFB45309) else Green,fontSize=9.sp,fontWeight=FontWeight.Bold)
                    }
                    Spacer(Modifier.height(5.dp))
                    Text("Cost: "+cash(p.purchasePrice)+"   ·   Selling: "+cash(p.sellingPrice),color=Muted,fontSize=10.sp)
                    Row(verticalAlignment=Alignment.CenterVertically) {
                        Text("In stock: ${p.stock} ${p.unit}  ·  Alert at ${p.threshold}",color=Ink,fontSize=10.sp,modifier=Modifier.weight(1f))
                        if(canManage) TextButton(onClick={scope.launch { busy=true;error="";message="";try { repository.setProductActive(workspace,p.id,!p.active);products=products.map { if(it.id==p.id) it.copy(active=!p.active) else it };message="Product status updated." } catch(e:Exception) {error=e.message ?: "Unable to update product status."} finally {busy=false} }},enabled=!busy) { Text(if(p.active) "Archive" else "Restore",color=Green,fontSize=10.sp) }
                    }
                }
                HorizontalDivider(color=Line)
            }
        } }
        item { Text("Stock changes are saved to your business workspace. Negative stock is blocked by the stock adjustment function.",color=Muted,fontSize=9.sp) }
    }
}

@Composable
private fun InventoryStat(title:String,value:String,modifier:Modifier=Modifier,alert:Boolean=false) {
    Card(modifier,shape=RoundedCornerShape(10.dp),colors=CardDefaults.cardColors(containerColor=Color.White),border=BorderStroke(1.dp,Line)) {
        Column(Modifier.padding(10.dp)) { Text(title,color=Muted,fontSize=8.sp); Text(value,color=if(alert) Color(0xFFB45309) else Ink,fontSize=19.sp,fontWeight=FontWeight.ExtraBold) }
    }
}


private data class CartEntry(val product: InventoryProduct, val quantity: Double)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SalesCheckoutScreen(workspace: BusinessWorkspace, repository: AuthRepository, modifier: Modifier = Modifier) {
    var products by remember { mutableStateOf<List<InventoryProduct>>(emptyList()) }
    var customers by remember { mutableStateOf<List<SaleCustomer>>(emptyList()) }
    var cart by remember { mutableStateOf<List<CartEntry>>(emptyList()) }
    var search by remember { mutableStateOf("") }
    var payment by remember { mutableStateOf("cash") }
    var customerId by remember { mutableStateOf("") }
    var discountText by remember { mutableStateOf("0") }
    var paidText by remember { mutableStateOf("") }
    var notes by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(true) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var receipt by remember { mutableStateOf<SaleReceipt?>(null) }
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val formatter = remember(workspace.currencyCode) {
        java.text.NumberFormat.getCurrencyInstance(java.util.Locale("en", "NG")).apply {
            currency = java.util.Currency.getInstance(workspace.currencyCode)
            maximumFractionDigits = 2
        }
    }
    fun cash(value: Double) = formatter.format(value)
    fun reload() {
        scope.launch {
            loading = true
            error = ""
            try {
                products = repository.loadProducts(workspace).filter { it.active }
                customers = repository.loadSaleCustomers(workspace)
            } catch (e: Exception) { error = e.message ?: "Unable to load checkout data." }
            finally { loading = false }
        }
    }
    LaunchedEffect(workspace.id) { reload() }
    val subtotal = cart.sumOf { it.product.sellingPrice * it.quantity }
    val discount = discountText.toDoubleOrNull() ?: 0.0
    val total = (subtotal - discount).coerceAtLeast(0.0)
    val amountPaid = if (payment == "credit") (paidText.toDoubleOrNull() ?: 0.0) else total
    val balance = (total - amountPaid).coerceAtLeast(0.0)
    val filtered = products.filter { it.stock > 0 && (it.name + " " + it.sku).contains(search, true) }

    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(15.dp, 18.dp, 15.dp, 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Text("SALES MANAGEMENT", color = Green, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.2.sp)
            Text("Create a sale", color = Ink, fontSize = 23.sp, fontWeight = FontWeight.ExtraBold)
            Text("Choose products, review the cart and complete checkout.", color = Muted, fontSize = 11.sp)
            TextButton(onClick = { reload() }, enabled = !loading) { Icon(Icons.Default.Refresh, null); Text("Refresh products") }
        }
        if (error.isNotBlank()) item { Text(error, Modifier.fillMaxWidth().background(Color(0xFFFFEEEE), RoundedCornerShape(9.dp)).padding(12.dp), color = Color(0xFFB42318), fontSize = 11.sp) }
        receipt?.let { saved -> item {
            Panel("Sale completed", "Receipt " + saved.receiptNumber) {
                Text("Total: " + cash(saved.total), color = Green, fontSize = 19.sp, fontWeight = FontWeight.ExtraBold)
                Text("Paid: " + cash(saved.amountPaid) + "   ·   Balance: " + cash(saved.balance), color = Muted, fontSize = 11.sp)
                Button(onClick = { receipt = null }, colors = ButtonDefaults.buttonColors(containerColor = Green)) { Text("New sale") }
            }
        } }
        item {
            Panel("Choose products", "Tap a product to add it to the current sale") {
                OutlinedTextField(search, { search = it }, modifier = Modifier.fillMaxWidth(), singleLine = true, label = { Text("Search by product name or SKU") }, leadingIcon = { Icon(Icons.Default.Search, null) })
                OutlinedButton(
                    onClick = {
                        error = ""
                        GmsBarcodeScanning.getClient(context).startScan()
                            .addOnSuccessListener { barcode ->
                                val code = barcode.rawValue.orEmpty()
                                search = code
                                val match = products.firstOrNull { it.sku.equals(code, ignoreCase = true) }
                                if (match == null) error = "No product matches barcode $code. Save this code as the product SKU first."
                                else {
                                    val old = cart.firstOrNull { it.product.id == match.id }
                                    cart = if (old == null) cart + CartEntry(match, 1.0)
                                        else if (old.quantity + 1 <= match.stock) cart.map { if (it.product.id == match.id) it.copy(quantity = it.quantity + 1) else it }
                                        else cart
                                }
                            }
                            .addOnFailureListener { error = it.message ?: "Unable to scan this barcode." }
                    },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Icon(Icons.Default.QrCodeScanner, null, tint = Green)
                    Spacer(Modifier.width(8.dp))
                    Text("Scan barcode / QR code", color = Green, fontWeight = FontWeight.Bold)
                }
                if (loading) Box(Modifier.fillMaxWidth().padding(18.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = Green) }
                else if (search.isBlank()) Text("Search by product name, SKU or barcode to display matching products.", color = Muted, fontSize = 11.sp, modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp))
                else if (filtered.isEmpty()) Empty("No matching products", "Try another product name, SKU or barcode.", Icons.Default.Inventory2)
                else filtered.forEach { p ->
                    Row(Modifier.fillMaxWidth().clickable {
                        val old = cart.firstOrNull { it.product.id == p.id }
                        if (old == null) cart = cart + CartEntry(p, 1.0)
                        else if (old.quantity + 1 <= p.stock) cart = cart.map { if (it.product.id == p.id) it.copy(quantity = it.quantity + 1) else it }
                    }.padding(vertical = 9.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(p.name, color = Ink, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            Text("Stock: ${p.stock} ${p.unit}", color = Muted, fontSize = 9.sp)
                        }
                        Text(cash(p.sellingPrice), color = Green, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        Icon(Icons.Default.AddCircle, null, tint = Green, modifier = Modifier.padding(start = 8.dp))
                    }
                    HorizontalDivider(color = Line)
                }
            }
        }
        item {
            Panel("Current sale", "${cart.size} product line(s)") {
                if (cart.isEmpty()) Empty("Your cart is empty", "Select products above to begin.", Icons.Default.ShoppingCart)
                cart.forEach { line ->
                    Column(Modifier.fillMaxWidth().padding(vertical = 6.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(line.product.name, color = Ink, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                Text(cash(line.product.sellingPrice) + " each", color = Muted, fontSize = 9.sp)
                            }
                            Text(cash(line.product.sellingPrice * line.quantity), color = Ink, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                            IconButton(onClick = { cart = cart.filterNot { it.product.id == line.product.id } }) { Icon(Icons.Default.DeleteOutline, "Remove", tint = Color(0xFFB42318)) }
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("Quantity", color = Muted, fontSize = 10.sp)
                            Spacer(Modifier.width(8.dp))
                            IconButton(onClick = { if (line.quantity > 1) cart = cart.map { if (it.product.id == line.product.id) it.copy(quantity = it.quantity - 1) else it } }) { Icon(Icons.Default.RemoveCircleOutline, null) }
                            Text(line.quantity.toString(), color = Ink, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            IconButton(onClick = { if (line.quantity + 1 <= line.product.stock) cart = cart.map { if (it.product.id == line.product.id) it.copy(quantity = it.quantity + 1) else it } }) { Icon(Icons.Default.AddCircleOutline, null) }
                        }
                    }
                    HorizontalDivider(color = Line)
                }
                if (cart.isNotEmpty()) {
                    var customerExpanded by remember { mutableStateOf(false) }
                    ExposedDropdownMenuBox(expanded = customerExpanded, onExpandedChange = { customerExpanded = !customerExpanded }) {
                        OutlinedTextField(value = customers.firstOrNull { it.id == customerId }?.name ?: "No customer selected", onValueChange = {}, readOnly = true, label = { Text("Customer (optional)") }, trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(customerExpanded) }, modifier = Modifier.menuAnchor().fillMaxWidth())
                        ExposedDropdownMenu(expanded = customerExpanded, onDismissRequest = { customerExpanded = false }) {
                            DropdownMenuItem(text = { Text("No customer selected") }, onClick = { customerId = ""; customerExpanded = false })
                            customers.forEach { customer -> DropdownMenuItem(text = { Text(customer.name) }, onClick = { customerId = customer.id; customerExpanded = false }) }
                        }
                    }
                    OutlinedTextField(discountText, { discountText = it }, label = { Text("Discount") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.fillMaxWidth())
                    var paymentExpanded by remember { mutableStateOf(false) }
                    ExposedDropdownMenuBox(expanded = paymentExpanded, onExpandedChange = { paymentExpanded = !paymentExpanded }) {
                        OutlinedTextField(value = when(payment) { "cash" -> "Cash"; "transfer" -> "Bank transfer"; "card" -> "Card"; "credit" -> "Credit / part payment"; else -> "Other" }, onValueChange = {}, readOnly = true, label = { Text("Payment method") }, trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(paymentExpanded) }, modifier = Modifier.menuAnchor().fillMaxWidth())
                        ExposedDropdownMenu(expanded = paymentExpanded, onDismissRequest = { paymentExpanded = false }) {
                            listOf("cash" to "Cash", "transfer" to "Bank transfer", "card" to "Card", "credit" to "Credit / part payment", "other" to "Other").forEach { (key, label) -> DropdownMenuItem(text = { Text(label) }, onClick = { payment = key; paymentExpanded = false }) }
                        }
                    }
                    if (payment == "credit") OutlinedTextField(paidText, { paidText = it }, label = { Text("Amount paid now") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(notes, { notes = it }, label = { Text("Sale note (optional)") }, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(4.dp))
                    Text("Subtotal: " + cash(subtotal), color = Muted, fontSize = 11.sp)
                    Text("Total: " + cash(total), color = Ink, fontSize = 17.sp, fontWeight = FontWeight.ExtraBold)
                    if (payment == "credit") Text("Outstanding: " + cash(balance), color = Color(0xFFB45309), fontSize = 11.sp)
                    Button(onClick = {
                        if (discount < 0 || discount > subtotal) { error = "Discount must be between zero and subtotal."; return@Button }
                        if (payment == "credit" && (customerId.isBlank() || amountPaid < 0 || amountPaid > total)) { error = "Choose a customer and enter a valid amount paid."; return@Button }
                        scope.launch {
                            busy = true; error = ""
                            try {
                                receipt = repository.completeSale(workspace, cart.map { it.product.id to it.quantity }, payment, if (payment == "credit") amountPaid else null, discount, customerId.ifBlank { null }, notes)
                                cart = emptyList(); discountText = "0"; paidText = ""; notes = ""; reload()
                            } catch (e: Exception) { error = e.message ?: "Unable to complete sale." }
                            finally { busy = false }
                        }
                    }, enabled = !busy && !loading && workspace.role in listOf("owner", "manager", "cashier"), modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = Green)) {
                        if (busy) CircularProgressIndicator(color = Color.White, modifier = Modifier.size(17.dp), strokeWidth = 2.dp) else Text("Complete sale", fontWeight = FontWeight.Bold)
                    }
                    Text("Stock is deducted only after the secure checkout operation succeeds.", color = Muted, fontSize = 9.sp)
                }
            }
        }
    }
}

@Composable
private fun FeaturePlaceholder(title: String, modifier: Modifier = Modifier) {
    Column(modifier.fillMaxSize().padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("WORKSPACE", color = Green, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.2.sp)
        Text(title, color = Ink, fontSize = 23.sp, fontWeight = FontWeight.ExtraBold)
        Text("Native Android screen", color = Muted, fontSize = 12.sp)
        Panel(title, "Matching the BizManager web workspace") {
            Empty("Screen implementation in progress", "This module will connect to the same business data and permissions as the website.", Icons.Default.Construction)
        }
    }
}@Composable
private fun AuthScreen(
    onSubmit: suspend (String, String, Boolean) -> String,
    onForgotPassword: suspend (String) -> String
) {
    var createAccount by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var message by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()

    Box(Modifier.fillMaxSize().background(
        androidx.compose.ui.graphics.Brush.linearGradient(listOf(Color(0xFF063B27), Color(0xFF087A50), Color(0xFFF2F7F3)), start = androidx.compose.ui.geometry.Offset.Zero, end = androidx.compose.ui.geometry.Offset(1100f, 1500f))
    ), contentAlignment = Alignment.Center) {
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 30.dp)
                .background(Color.White, RoundedCornerShape(28.dp))
                .padding(horizontal = 24.dp, vertical = 28.dp),
            verticalArrangement = Arrangement.spacedBy(13.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                androidx.compose.foundation.Image(
                    painter = painterResource(id = R.drawable.bizmanager_mark),
                    contentDescription = "BizManager logo",
                    modifier = Modifier.size(58.dp)
                )
                Spacer(Modifier.width(12.dp))
                Column {
                    Text("BizManager", color = Ink, fontSize = 21.sp, fontWeight = FontWeight.ExtraBold)
                    Text("BY EROCORE TECHNOLOGIES", color = Muted, fontSize = 9.sp, letterSpacing = 1.1.sp)
                }
            }
            Spacer(Modifier.height(9.dp))
            Text("BUSINESS MANAGEMENT, SIMPLIFIED", color = Green, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.35.sp)
            Text(if (createAccount) "Create your account" else "Welcome back", color = Ink, fontSize = 29.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.6).sp)
            Text(if (createAccount) "Set up your access and start managing your business." else "Sign in to continue to your business workspace.", color = Muted, fontSize = 12.sp)
            OutlinedTextField(
                value = email, onValueChange = { email = it; error = ""; message = "" },
                label = { Text("Email address") }, placeholder = { Text("you@example.com") },
                singleLine = true, modifier = Modifier.fillMaxWidth(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                shape = RoundedCornerShape(12.dp)
            )
            OutlinedTextField(
                value = password, onValueChange = { password = it; error = ""; message = "" },
                label = { Text("Password") }, placeholder = { Text("At least 8 characters") },
                singleLine = true, modifier = Modifier.fillMaxWidth(),
                visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                trailingIcon = {
                    IconButton(onClick = { showPassword = !showPassword }) {
                        Icon(if (showPassword) Icons.Default.VisibilityOff else Icons.Default.Visibility,
                            if (showPassword) "Hide password" else "Show password", tint = Muted)
                    }
                },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                shape = RoundedCornerShape(12.dp)
            )
            if (!createAccount) {
                TextButton(
                    onClick = {
                        busy = true; error = ""; message = ""
                        scope.launch {
                            val result = onForgotPassword(email.trim())
                            if (result.startsWith("ERROR:")) error = result.removePrefix("ERROR:").trim()
                            else message = result
                            busy = false
                        }
                    },
                    enabled = !busy && email.contains("@"),
                    modifier = Modifier.align(Alignment.End)
                ) { Text("Forgot password?", color = Green, fontWeight = FontWeight.SemiBold) }
            }
            if (error.isNotBlank()) Text(error, color = Color(0xFFB42318), fontSize = 11.sp)
            if (message.isNotBlank()) Text(message, color = Green, fontSize = 11.sp)
            Button(
                onClick = {
                    busy = true; error = ""; message = ""
                    scope.launch {
                        val result = onSubmit(email.trim(), password, createAccount)
                        if (result.startsWith("ERROR:")) error = result.removePrefix("ERROR:").trim()
                        else message = result
                        busy = false
                    }
                },
                enabled = !busy && email.contains("@") && password.length >= 8,
                modifier = Modifier.fillMaxWidth().height(54.dp),
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Green)
            ) {
                if (busy) CircularProgressIndicator(color = Color.White, modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                else Text(if (createAccount) "Create account" else "Sign in", fontWeight = FontWeight.Bold)
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                Text(if (createAccount) "Already have an account? " else "New to BizManager? ", color = Muted, fontSize = 11.sp)
                Text(if (createAccount) "Sign in" else "Create an account", color = Green, fontSize = 11.sp, fontWeight = FontWeight.Bold,
                    modifier = Modifier.clickable { createAccount = !createAccount; error = ""; message = "" })
            }
            Text("Your business data stays protected by your workspace access.", color = Muted, fontSize = 9.sp, modifier = Modifier.align(Alignment.CenterHorizontally))
        }
    }
}

