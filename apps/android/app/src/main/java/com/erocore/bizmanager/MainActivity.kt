package com.erocore.bizmanager

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val BizGreen = Color(0xFF087A50)
private val BizInk = Color(0xFF17251F)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(colorScheme = lightColorScheme(primary = BizGreen, onBackground = BizInk)) {
                Surface(modifier = Modifier.fillMaxSize(), color = Color(0xFFF6F8F6)) {
                    DashboardScreen()
                }
            }
        }
    }
}

@Composable
private fun DashboardScreen() {
    Column(
        modifier = Modifier.fillMaxSize().padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp)
    ) {
        Text("BizManager", color = BizGreen, fontSize = 24.sp)
        Text("Business management made simple", color = Color(0xFF78857E))
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("GOOD AFTERNOON", color = BizGreen, fontSize = 11.sp)
            Text("Your business overview", color = BizInk, fontSize = 23.sp)
        }
        Card(
            colors = CardDefaults.cardColors(containerColor = BizGreen),
            shape = RoundedCornerShape(18.dp)
        ) {
            Column(Modifier.fillMaxWidth().padding(20.dp)) {
                Text("TOTAL SALES TODAY", color = Color(0xFFD8F0E3), fontSize = 11.sp)
                Spacer(Modifier.height(8.dp))
                Text("₦0", color = Color.White, fontSize = 30.sp)
                Text("Connect your business to get started", color = Color(0xFFD8F0E3), fontSize = 12.sp)
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            MetricCard("Expenses", "₦0", Modifier.weight(1f))
            MetricCard("Estimated profit", "₦0", Modifier.weight(1f))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            MetricCard("Products", "0", Modifier.weight(1f))
            MetricCard("Outstanding debts", "₦0", Modifier.weight(1f))
        }
        Text("Recent activity", color = BizInk, fontSize = 17.sp)
        Text("Your sales and expenses will appear here.", color = Color(0xFF78857E), fontSize = 13.sp)
    }
}

@Composable
private fun MetricCard(title: String, value: String, modifier: Modifier = Modifier) {
    Card(
        modifier = modifier,
        colors = CardDefaults.cardColors(containerColor = Color.White),
        shape = RoundedCornerShape(14.dp)
    ) {
        Column(Modifier.padding(15.dp)) {
            Text(title, color = Color(0xFF78857E), fontSize = 11.sp)
            Spacer(Modifier.height(8.dp))
            Text(value, color = BizInk, fontSize = 19.sp)
        }
    }
}
