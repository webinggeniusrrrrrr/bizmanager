package com.erocore.bizmanager

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

private val Green = Color(0xFF087A50)
private val DeepGreen = Color(0xFF075C3E)
private val Ink = Color(0xFF17251F)
private val Muted = Color(0xFF78857E)
private val Canvas = Color(0xFFF6F8F6)
private val Line = Color(0xFFE8EEE9)
private val Mint = Color(0xFFEAF5EF)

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
    Page("Business settings", "Profile and receipt preferences", Icons.Default.Settings)
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { BizManagerApp(AuthRepository(applicationContext)) }
    }
}

@Composable
private fun BizManagerApp(repository: AuthRepository) {
    var loading by remember { mutableStateOf(true) }
    var signedIn by remember { mutableStateOf(false) }
    var workspace by remember { mutableStateOf<BusinessWorkspace?>(null) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) {
        try {
            val restored = repository.restoreSession()
            if (restored) {
                workspace = repository.loadWorkspace()
                signedIn = true
            }
        } catch (_: Exception) {
            signedIn = false
        } finally {
            loading = false
        }
    }

    MaterialTheme(colorScheme = lightColorScheme(primary = Green, secondary = DeepGreen, background = Canvas, surface = Color.White, onSurface = Ink)) {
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
                            signedIn = true
                            result.message
                        }
                    } catch (error: Exception) {
                        "ERROR: " + (error.message ?: "Unable to sign in. Please try again.")
                    }
                }
            )
            workspace == null -> NoBusinessScreen(
                onSignOut = {
                    scope.launch { repository.signOut(); signedIn = false; workspace = null }
                }
            )
            else -> WorkspaceApp(workspace!!, onSignOut = {
                scope.launch { repository.signOut(); signedIn = false; workspace = null }
            })
        }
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
private fun WorkspaceApp(workspace: BusinessWorkspace, onSignOut: () -> Unit) {
    var selected by remember { mutableStateOf("Overview") }
    val drawer = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    ModalNavigationDrawer(
        drawerState = drawer,
        drawerContent = {
            ModalDrawerSheet(drawerContainerColor = Color.White) {
                Column(Modifier.fillMaxWidth().padding(18.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(38.dp).background(Green, RoundedCornerShape(11.dp)), contentAlignment = Alignment.Center) {
                            Text("B", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold)
                        }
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
            if (selected == "Overview") Dashboard(workspace, Modifier.padding(padding))
            else FeaturePlaceholder(selected, Modifier.padding(padding))
        }
    }
}

@Composable
private fun Dashboard(workspace: BusinessWorkspace, modifier: Modifier = Modifier) {
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(15.dp, 22.dp, 15.dp, 30.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item {
            Text("BUSINESS OVERVIEW", color = Green, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.2.sp)
            Text("Your business at a glance", color = Ink, fontSize = 23.sp, fontWeight = FontWeight.ExtraBold)
            Text("Here’s what’s happening in " + workspace.name + " today.", color = Muted, fontSize = 11.sp)
            Spacer(Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically) { Box(Modifier.size(7.dp).background(Color(0xFF24A36D), CircleShape)); Spacer(Modifier.width(6.dp)); Text("Workspace active · " + workspace.role, color = Green, fontSize = 10.sp, fontWeight = FontWeight.SemiBold) }
        }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                    Metric("Sales today", "₦0.00", "0 completed sales", Icons.Default.TrendingUp, Modifier.weight(1f))
                    Metric("Expenses today", "₦0.00", "Expenses recorded", Icons.Default.RemoveCircleOutline, Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                    Metric("Sales this month", "₦0.00", "0 completed sales", Icons.Default.ShowChart, Modifier.weight(1f))
                    Metric("Expenses this month", "₦0.00", "Operating costs", Icons.Default.Payments, Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                    Metric("Outstanding debts", "₦0.00", "Unpaid balances", Icons.Default.Schedule, Modifier.weight(1f))
                    Metric("Products in stock", "0", "0 need restocking", Icons.Default.Inventory2, Modifier.weight(1f))
                }
            }
        }
        item { Panel("Recent sales", "Your latest recorded transactions") { Empty("No sales recorded yet", "Your latest sales will appear here.", Icons.Default.ReceiptLong) } }
        item { Panel("Stock watch", "Products at or below their alert level") { Empty("Stock levels look good", "Your inventory alerts will appear here.", Icons.Default.CheckCircle) } }
        item {
            Text("SHORTCUTS", color = Green, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.2.sp)
            Text("Quick actions", color = Ink, fontSize = 17.sp, fontWeight = FontWeight.Bold)
            Text("Get common tasks done without searching through the menu.", color = Muted, fontSize = 10.sp)
            Spacer(Modifier.height(8.dp))
            listOf("New sale" to "Checkout a customer", "Add product" to "Update your inventory", "Add customer" to "Manage customer records", "View reports" to "Review business performance").forEach { (title, sub) ->
                Row(Modifier.fillMaxWidth().padding(vertical = 4.dp).background(Color.White, RoundedCornerShape(10.dp)).clickable { }.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(32.dp).background(Mint, RoundedCornerShape(8.dp)), contentAlignment = Alignment.Center) { Icon(Icons.Default.ChevronRight, null, tint = Green) }
                    Spacer(Modifier.width(10.dp))
                    Column { Text(title, color = Ink, fontSize = 11.sp, fontWeight = FontWeight.Bold); Text(sub, color = Muted, fontSize = 9.sp) }
                    Spacer(Modifier.weight(1f)); Icon(Icons.Default.ChevronRight, null, tint = Muted)
                }
            }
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
private fun Panel(title: String, subtitle: String, body: @Composable ColumnScope.() -> Unit) {
    Card(shape = RoundedCornerShape(12.dp), colors = CardDefaults.cardColors(containerColor = Color.White), border = BorderStroke(1.dp, Line)) {
        Column(Modifier.fillMaxWidth().padding(15.dp)) { Text(title, color = Ink, fontSize = 14.sp, fontWeight = FontWeight.Bold); Text(subtitle, color = Muted, fontSize = 9.sp); Spacer(Modifier.height(12.dp)); body() }
    }
}

@Composable
private fun Empty(title: String, subtitle: String, icon: ImageVector) {
    Column(Modifier.fillMaxWidth().padding(vertical = 12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Icon(icon, null, tint = Green, modifier = Modifier.size(25.dp)); Spacer(Modifier.height(6.dp))
        Text(title, color = Ink, fontSize = 11.sp, fontWeight = FontWeight.Bold); Text(subtitle, color = Muted, fontSize = 9.sp)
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
}
