package com.erocore.bizmanager

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import java.time.LocalDate

private fun cash(w:BusinessWorkspace,v:Double)=java.text.NumberFormat.getCurrencyInstance(java.util.Locale("en","NG")).apply{currency=java.util.Currency.getInstance(w.currencyCode);maximumFractionDigits=2}.format(v)
private fun shortDate(s:String)=s.take(10).ifBlank{"—"}
@Composable private fun FeatureHeading(t:String,s:String){Column{Text("WORKSPACE",color=Green,fontSize=10.sp,fontWeight=FontWeight.Bold,letterSpacing=1.sp);Text(t,color=Ink,fontSize=23.sp,fontWeight=FontWeight.ExtraBold);Text(s,color=Muted,fontSize=11.sp)}}
@Composable private fun StatCard(t:String,v:String,m:Modifier=Modifier){Card(m,colors=CardDefaults.cardColors(containerColor=Color.White),border=BorderStroke(1.dp,Line),shape=RoundedCornerShape(11.dp)){Column(Modifier.padding(12.dp)){Text(t,color=Muted,fontSize=9.sp);Text(v,color=Ink,fontSize=14.sp,fontWeight=FontWeight.Bold)}}}
@Composable private fun Err(s:String){Text(s,Modifier.fillMaxWidth().background(Color(0xFFFFEEEE),RoundedCornerShape(8.dp)).padding(10.dp),color=Color(0xFFB42318),fontSize=10.sp)}
@Composable private fun Busy(){Box(Modifier.fillMaxWidth().padding(18.dp),contentAlignment=Alignment.Center){CircularProgressIndicator(color=Green)}}

@Composable
fun TransactionsScreen(w:BusinessWorkspace,r:AuthRepository,m:Modifier=Modifier){
 var rows by remember{mutableStateOf(emptyList<TransactionRow>())};var loading by remember{mutableStateOf(true)};var error by remember{mutableStateOf("")};var query by remember{mutableStateOf("")};var chosen by remember{mutableStateOf<TransactionRow?>(null)}
 val scope=rememberCoroutineScope()
 fun load(){scope.launch{loading=true;error="";try{rows=r.loadTransactions(w)}catch(e:Exception){error=e.message?:"Could not load sales"}finally{loading=false}}}
 LaunchedEffect(w.id){load()}
 LazyColumn(m.fillMaxSize(),contentPadding=PaddingValues(16.dp),verticalArrangement=Arrangement.spacedBy(11.dp)){
 item{FeatureHeading("Transactions & receipts","Search recorded sales and inspect payment details.")}
 item{StatCard("Total transactions",rows.size.toString())}
 item{OutlinedTextField(query,{query=it},modifier=Modifier.fillMaxWidth(),singleLine=true,label={Text("Search receipt, customer or status")},leadingIcon={Icon(Icons.Default.Search,null)})}
 if(error.isNotBlank())item{Err(error)};if(loading)item{Busy()}
 items(rows.filter{(it.receipt+" "+it.customer+" "+it.status).contains(query,true)}){x->
 Card(onClick={chosen=x},colors=CardDefaults.cardColors(containerColor=Color.White),border=BorderStroke(1.dp,Line),shape=RoundedCornerShape(12.dp)){
 Row(Modifier.fillMaxWidth().padding(13.dp),verticalAlignment=Alignment.CenterVertically){Icon(Icons.Default.ReceiptLong,null,tint=Green);Spacer(Modifier.width(9.dp));Column(Modifier.weight(1f)){Text("Receipt #"+x.receipt,color=Ink,fontWeight=FontWeight.Bold,fontSize=12.sp);Text((x.customer.ifBlank{"Walk-in"})+" · "+shortDate(x.soldAt),color=Muted,fontSize=9.sp);Text(x.status+" · "+x.method,color=Green,fontSize=9.sp)};Text(cash(w,x.total),color=Ink,fontWeight=FontWeight.Bold,fontSize=12.sp)}
 }}
 }
 chosen?.let{x->AlertDialog(onDismissRequest={chosen=null},title={Text("Receipt #"+x.receipt)},text={Column(verticalArrangement=Arrangement.spacedBy(6.dp)){Text(w.name,fontWeight=FontWeight.Bold);Text("Customer: "+x.customer.ifBlank{"Walk-in"});Text("Date: "+x.soldAt.replace("T"," ").take(16));Text("Payment: "+x.method);Text("Status: "+x.status);HorizontalDivider();Text("Total: "+cash(w,x.total),fontWeight=FontWeight.Bold);Text("Paid: "+cash(w,x.paid));Text("Balance: "+cash(w,(x.total-x.paid).coerceAtLeast(0.0)));if(x.notes.isNotBlank())Text(x.notes)}},confirmButton={TextButton(onClick={chosen=null}){Text("Close")}})}
}

@Composable
fun CustomersScreen(w:BusinessWorkspace,r:AuthRepository,m:Modifier=Modifier){
 var cs by remember{mutableStateOf(emptyList<CustomerRecord>())};var debts by remember{mutableStateOf(emptyList<DebtRow>())};var loading by remember{mutableStateOf(true)};var error by remember{mutableStateOf("")};var add by remember{mutableStateOf(false)}
 var name by remember{mutableStateOf("")};var phone by remember{mutableStateOf("")};var email by remember{mutableStateOf("")};var notes by remember{mutableStateOf("")};var query by remember{mutableStateOf("")}
 var debt by remember{mutableStateOf<DebtRow?>(null)};var amount by remember{mutableStateOf("")};var method by remember{mutableStateOf("cash")};var note by remember{mutableStateOf("")};var busy by remember{mutableStateOf(false)}
 val scope=rememberCoroutineScope()
 fun load(){scope.launch{loading=true;error="";try{cs=r.loadCustomers(w);debts=r.loadDebts(w)}catch(e:Exception){error=e.message?:"Could not load customer data"}finally{loading=false}}}
 LaunchedEffect(w.id){load()}
 LazyColumn(m.fillMaxSize(),contentPadding=PaddingValues(16.dp),verticalArrangement=Arrangement.spacedBy(11.dp)){
 item{FeatureHeading("Customers & debts","Save customer contacts and record debt repayments.")}
 item{Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){StatCard("Customers",cs.size.toString(),Modifier.weight(1f));StatCard("Outstanding",cash(w,debts.sumOf{it.balance}),Modifier.weight(1f))}}
 item{Button(onClick={add=!add},modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Green)){Text(if(add)"Close form" else "Add customer")}}
 if(add)item{Panel("New customer","Customer details"){OutlinedTextField(name,{name=it},label={Text("Name")},modifier=Modifier.fillMaxWidth());OutlinedTextField(phone,{phone=it},label={Text("Phone")},modifier=Modifier.fillMaxWidth());OutlinedTextField(email,{email=it},label={Text("Email")},modifier=Modifier.fillMaxWidth());OutlinedTextField(notes,{notes=it},label={Text("Notes")},modifier=Modifier.fillMaxWidth());Button(enabled=!busy&&name.isNotBlank(),onClick={scope.launch{busy=true;try{r.createCustomer(w,name,phone,email,notes);name="";phone="";email="";notes="";add=false;load()}catch(e:Exception){error=e.message?:"Save failed"}finally{busy=false}}},modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Green)){Text("Save customer")}}}
 item{OutlinedTextField(query,{query=it},modifier=Modifier.fillMaxWidth(),label={Text("Search customers")},singleLine=true)}
 if(error.isNotBlank())item{Err(error)};if(loading)item{Busy()}
 item{Panel("Customer directory","Saved customer records"){cs.filter{(it.name+" "+it.phone+" "+it.email).contains(query,true)}.forEach{x->Column(Modifier.padding(vertical=7.dp)){Text(x.name,color=Ink,fontWeight=FontWeight.Bold);Text(x.phone+" · "+x.email,color=Muted,fontSize=10.sp);if(x.notes.isNotBlank())Text(x.notes,color=Muted,fontSize=10.sp)};HorizontalDivider(color=Line)}}}
 item{Panel("Outstanding debts","Repayments are recorded through the secure database function"){if(debts.isEmpty())Text("No open debts.",color=Muted);debts.forEach{x->Column(Modifier.padding(vertical=8.dp)){Text(x.customer,color=Ink,fontWeight=FontWeight.Bold);Text("Balance "+cash(w,x.balance)+" · Due "+shortDate(x.dueDate),color=Muted,fontSize=10.sp);TextButton(onClick={debt=x;amount=x.balance.toString()}){Text("Record repayment",color=Green)}};HorizontalDivider(color=Line)}}}
 }
 debt?.let{x->AlertDialog(onDismissRequest={debt=null},title={Text("Record repayment")},text={Column(verticalArrangement=Arrangement.spacedBy(7.dp)){Text(x.customer+" · "+cash(w,x.balance));OutlinedTextField(amount,{amount=it},label={Text("Amount")},keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal));OutlinedTextField(method,{method=it},label={Text("Method")});OutlinedTextField(note,{note=it},label={Text("Note")});if(error.isNotBlank())Err(error)}},confirmButton={TextButton(enabled=!busy,onClick={val v=amount.toDoubleOrNull();if(v==null||v<=0||v>x.balance)error="Enter a valid amount." else scope.launch{busy=true;try{r.recordDebtPayment(w,x.id,v,method,note);debt=null;note="";load()}catch(e:Exception){error=e.message?:"Payment failed"}finally{busy=false}}}){Text("Save")}},dismissButton={TextButton(onClick={debt=null}){Text("Cancel")}})}
}

@Composable
fun ExpensesScreen(w:BusinessWorkspace,r:AuthRepository,m:Modifier=Modifier){
 var rows by remember{mutableStateOf(emptyList<ExpenseRecord>())};var loading by remember{mutableStateOf(true)};var error by remember{mutableStateOf("")};var add by remember{mutableStateOf(false)}
 var category by remember{mutableStateOf("General")};var desc by remember{mutableStateOf("")};var amount by remember{mutableStateOf("")};var method by remember{mutableStateOf("cash")};var date by remember{mutableStateOf(LocalDate.now().toString())};var busy by remember{mutableStateOf(false)}
 val scope=rememberCoroutineScope();val canEdit=w.role=="owner"||w.role=="manager"
 fun load(){scope.launch{loading=true;try{rows=r.loadExpenses(w)}catch(e:Exception){error=e.message?:"Unable to load expenses"}finally{loading=false}}}
 LaunchedEffect(w.id){load()}
 LazyColumn(m.fillMaxSize(),contentPadding=PaddingValues(16.dp),verticalArrangement=Arrangement.spacedBy(11.dp)){
 item{FeatureHeading("Expenses","Record and review business operating costs.")}
 item{Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){StatCard("Expense records",rows.size.toString(),Modifier.weight(1f));StatCard("Total",cash(w,rows.sumOf{it.amount}),Modifier.weight(1f))}}
 if(canEdit)item{Button(onClick={add=!add},modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Green)){Text(if(add)"Close form" else "Record expense")}}
 if(add&&canEdit)item{Panel("New expense","Enter the expense details"){OutlinedTextField(category,{category=it},label={Text("Category")},modifier=Modifier.fillMaxWidth());OutlinedTextField(desc,{desc=it},label={Text("Description")},modifier=Modifier.fillMaxWidth());OutlinedTextField(amount,{amount=it},label={Text("Amount")},keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal),modifier=Modifier.fillMaxWidth());OutlinedTextField(method,{method=it},label={Text("Payment method")},modifier=Modifier.fillMaxWidth());OutlinedTextField(date,{date=it},label={Text("Date YYYY-MM-DD")},modifier=Modifier.fillMaxWidth());Button(enabled=!busy&&desc.isNotBlank()&&(amount.toDoubleOrNull()?:0.0)>0,onClick={scope.launch{busy=true;try{r.createExpense(w,category,desc,amount.toDouble(),method,date);desc="";amount="";add=false;load()}catch(e:Exception){error=e.message?:"Unable to save"}finally{busy=false}}},modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Green)){Text("Save expense")}}}
 if(error.isNotBlank())item{Err(error)};if(loading)item{Busy()}
 item{Panel("Expense history","Recent expense entries"){rows.forEach{x->Row(Modifier.fillMaxWidth().padding(vertical=8.dp),verticalAlignment=Alignment.CenterVertically){Column(Modifier.weight(1f)){Text(x.description,color=Ink,fontWeight=FontWeight.Bold,fontSize=12.sp);Text(x.category+" · "+shortDate(x.date)+" · "+x.method,color=Muted,fontSize=9.sp)};Text(cash(w,x.amount),color=Ink,fontWeight=FontWeight.Bold)};HorizontalDivider(color=Line)}}}
 }
}

@Composable
fun ReportsScreen(w:BusinessWorkspace,r:AuthRepository,m:Modifier=Modifier){
 var sales by remember{mutableStateOf(emptyList<TransactionRow>())};var expenses by remember{mutableStateOf(emptyList<ExpenseRecord>())};var loading by remember{mutableStateOf(true)};var error by remember{mutableStateOf("")}
 var from by remember{mutableStateOf(LocalDate.now().withDayOfMonth(1).toString())};var to by remember{mutableStateOf(LocalDate.now().toString())};val scope=rememberCoroutineScope()
 LaunchedEffect(w.id){scope.launch{try{sales=r.loadTransactions(w);expenses=r.loadExpenses(w)}catch(e:Exception){error=e.message?:"Report data unavailable"}finally{loading=false}}}
 val s=sales.filter{it.soldAt.take(10)>=from&&it.soldAt.take(10)<=to&&it.status=="completed"};val e=expenses.filter{it.date>=from&&it.date<=to};val revenue=s.sumOf{it.total};val cost=e.sumOf{it.amount}
 LazyColumn(m.fillMaxSize(),contentPadding=PaddingValues(16.dp),verticalArrangement=Arrangement.spacedBy(11.dp)){
 item{FeatureHeading("Financial reports","Review completed sales and recorded expenses.")}
 item{Panel("Report period","Dates use YYYY-MM-DD"){OutlinedTextField(from,{from=it},label={Text("From")},modifier=Modifier.fillMaxWidth());OutlinedTextField(to,{to=it},label={Text("To")},modifier=Modifier.fillMaxWidth())}}
 if(error.isNotBlank())item{Err(error)};if(loading)item{Busy()}
 item{Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){StatCard("Revenue",cash(w,revenue),Modifier.weight(1f));StatCard("Expenses",cash(w,cost),Modifier.weight(1f))}}
 item{Panel("Summary","Calculated from saved records in the selected period"){Text("Completed sales: "+s.size,color=Ink);Text("Expense entries: "+e.size,color=Ink);HorizontalDivider();Text("Sales less recorded expenses",color=Muted,fontSize=10.sp);Text(cash(w,revenue-cost),color=Green,fontSize=22.sp,fontWeight=FontWeight.ExtraBold);Text("This is an operational summary, not an audited or tax statement.",color=Muted,fontSize=9.sp)}}
 item{Panel("Expenses by category","Selected date range"){e.groupBy{it.category}.forEach{(k,v)->Row(Modifier.fillMaxWidth().padding(vertical=5.dp)){Text(k,Modifier.weight(1f),color=Ink);Text(cash(w,v.sumOf{it.amount}),color=Ink,fontWeight=FontWeight.Bold)}}}}
 }
}

@Composable
fun StaffScreen(w:BusinessWorkspace,r:AuthRepository,m:Modifier=Modifier){
 var members by remember{mutableStateOf(emptyList<MemberRecord>())};var error by remember{mutableStateOf("")};var loading by remember{mutableStateOf(true)};val scope=rememberCoroutineScope();val context=LocalContext.current
 LaunchedEffect(w.id){scope.launch{try{members=r.loadMembers(w)}catch(e:Exception){error=e.message?:"Could not load staff"}finally{loading=false}}}
 LazyColumn(m.fillMaxSize(),contentPadding=PaddingValues(16.dp),verticalArrangement=Arrangement.spacedBy(11.dp)){
 item{FeatureHeading("Staff management","Review people who have access to this workspace.")}
 item{StatCard("Team members",members.size.toString())}
 if(error.isNotBlank())item{Err(error)};if(loading)item{Busy()}
 item{Panel("Workspace members","Member identifiers are partially hidden"){members.forEach{x->Row(Modifier.fillMaxWidth().padding(vertical=8.dp),verticalAlignment=Alignment.CenterVertically){Column(Modifier.weight(1f)){Text("Member "+x.userId.take(8)+"…",color=Ink,fontWeight=FontWeight.Bold);Text("Joined "+shortDate(x.createdAt),color=Muted,fontSize=9.sp)};AssistChip(onClick={},label={Text(x.role)})};HorizontalDivider(color=Line)}}}
 item{Panel("Staff invitations","Invitation links are managed through the secure website invite flow."){Text("To create or copy an invitation, open the BizManager website. Team members appear here after accepting their invite.",color=Muted,fontSize=11.sp);Button(onClick={context.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW,android.net.Uri.parse("https://bizmanager-two.vercel.app/login")))},modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Green)){Text("Open BizManager website")}}}
 }
}

@Composable
fun ActivityScreen(w:BusinessWorkspace,r:AuthRepository,m:Modifier=Modifier){
 var rows by remember{mutableStateOf(emptyList<ActivityRecord>())};var error by remember{mutableStateOf("")};var loading by remember{mutableStateOf(true)};var query by remember{mutableStateOf("")};val scope=rememberCoroutineScope()
 fun load(){scope.launch{loading=true;try{rows=r.loadActivity(w)}catch(e:Exception){error=e.message?:"Could not load activity"}finally{loading=false}}}
 LaunchedEffect(w.id){load()}
 LazyColumn(m.fillMaxSize(),contentPadding=PaddingValues(16.dp),verticalArrangement=Arrangement.spacedBy(11.dp)){
 item{FeatureHeading("Staff activity history","Recent actions recorded for this business.")}
 item{Row(verticalAlignment=Alignment.CenterVertically){StatCard("Activity events",rows.size.toString(),Modifier.weight(1f));TextButton(onClick={load()},enabled=!loading){Text("Refresh")}}}
 item{OutlinedTextField(query,{query=it},modifier=Modifier.fillMaxWidth(),label={Text("Search actions")},singleLine=true)}
 if(error.isNotBlank())item{Err(error)};if(loading)item{Busy()}
 item{Panel("Activity log","Newest events first"){rows.filter{(it.action+" "+it.entityType+" "+it.details).contains(query,true)}.forEach{x->Column(Modifier.padding(vertical=8.dp)){Text(x.action.replace("_"," "),color=Ink,fontWeight=FontWeight.Bold,fontSize=12.sp);Text(x.entityType+" · "+x.createdAt.replace("T"," ").take(16),color=Muted,fontSize=9.sp);Text("Actor "+x.actorId.take(8)+"…",color=Muted,fontSize=9.sp);if(x.details.isNotBlank())Text(x.details.take(220),color=Muted,fontSize=9.sp)};HorizontalDivider(color=Line)}}}
 }
}

@Composable
fun BusinessSettingsScreen(w:BusinessWorkspace,r:AuthRepository,m:Modifier=Modifier){
 var phone by remember{mutableStateOf("")};var email by remember{mutableStateOf("")};var address by remember{mutableStateOf("")};var footer by remember{mutableStateOf("")};var sp by remember{mutableStateOf(true)};var sa by remember{mutableStateOf(true)};var se by remember{mutableStateOf(true)}
 var loading by remember{mutableStateOf(true)};var busy by remember{mutableStateOf(false)};var error by remember{mutableStateOf("")};var message by remember{mutableStateOf("")};val scope=rememberCoroutineScope()
 LaunchedEffect(w.id){scope.launch{try{val x=r.loadBusinessSettings(w);phone=x.optString("phone");email=x.optString("email");address=x.optString("address");footer=x.optString("receipt_footer");sp=x.optBoolean("receipt_show_phone",true);sa=x.optBoolean("receipt_show_address",true);se=x.optBoolean("receipt_show_email",true)}catch(e:Exception){error=e.message?:"Unable to load settings"}finally{loading=false}}}
 LazyColumn(m.fillMaxSize(),contentPadding=PaddingValues(16.dp),verticalArrangement=Arrangement.spacedBy(11.dp)){
 item{FeatureHeading("Business settings","Update business contact details and receipt preferences.")}
 item{Panel("Business profile",w.name+" · "+w.category){if(loading)Busy();OutlinedTextField(phone,{phone=it},label={Text("Phone")},modifier=Modifier.fillMaxWidth());OutlinedTextField(email,{email=it},label={Text("Email")},modifier=Modifier.fillMaxWidth());OutlinedTextField(address,{address=it},label={Text("Address")},modifier=Modifier.fillMaxWidth());OutlinedTextField(footer,{footer=it},label={Text("Receipt footer")},modifier=Modifier.fillMaxWidth(),minLines=2)}}
 item{Panel("Receipt display","Choose which contact details appear on receipts"){Row(verticalAlignment=Alignment.CenterVertically){Text("Show phone",Modifier.weight(1f),color=Ink);Switch(sp,{sp=it})};Row(verticalAlignment=Alignment.CenterVertically){Text("Show address",Modifier.weight(1f),color=Ink);Switch(sa,{sa=it})};Row(verticalAlignment=Alignment.CenterVertically){Text("Show email",Modifier.weight(1f),color=Ink);Switch(se,{se=it})};if(error.isNotBlank())Err(error);if(message.isNotBlank())Text(message,color=Green);Button(enabled=!busy&&!loading&&w.role in listOf("owner","manager"),onClick={scope.launch{busy=true;error="";try{r.updateBusinessSettings(w,phone,email,address,footer,sp,sa,se);message="Settings saved."}catch(e:Exception){error=e.message?:"Save failed"}finally{busy=false}}},modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Green)){Text(if(busy)"Saving..." else "Save settings")};if(w.role !in listOf("owner","manager"))Text("Only owners and managers can edit business settings.",color=Muted,fontSize=10.sp)}}
 }
}
