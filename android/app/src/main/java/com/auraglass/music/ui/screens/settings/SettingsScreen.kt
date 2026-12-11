package com.auraglass.music.ui.screens.settings

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.auraglass.music.ui.theme.ElectricViolet
import com.auraglass.music.ui.theme.TextSecondary

@Composable
fun SettingsScreen() {
    var highQuality by remember { mutableStateOf(true) }
    var gapless by remember { mutableStateOf(true) }
    var crossfade by remember { mutableStateOf(false) }
    var normalize by remember { mutableStateOf(false) }

    Column(modifier = Modifier.fillMaxSize()) {
        Text(
            text = "Settings",
            style = MaterialTheme.typography.headlineMedium,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(16.dp),
        )

        Text(
            text = "Playback",
            style = MaterialTheme.typography.titleSmall,
            color = ElectricViolet,
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
        )

        SettingToggle(
            title = "High quality streaming",
            subtitle = "Prefer higher bitrate when available",
            checked = highQuality,
            onChange = { highQuality = it },
        )
        SettingToggle(
            title = "Gapless playback",
            subtitle = "No silence between tracks",
            checked = gapless,
            onChange = { gapless = it },
        )
        SettingToggle(
            title = "Crossfade",
            subtitle = "Fade between tracks",
            checked = crossfade,
            onChange = { crossfade = it },
        )
        SettingToggle(
            title = "Volume normalize",
            subtitle = "Even out loudness across tracks",
            checked = normalize,
            onChange = { normalize = it },
        )

        HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp))

        Text(
            text = "About",
            style = MaterialTheme.typography.titleSmall,
            color = ElectricViolet,
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
        )

        SettingLink(title = "Version", value = "2.0.0")
        SettingLink(title = "Music source", value = "Audius Open Music")
        SettingLink(title = "Website", value = "vishalvc950.github.io/VYBE")

        Spacer(modifier = Modifier.height(32.dp))

        Text(
            text = "VYBE — Cinematic Liquid Glass Music",
            style = MaterialTheme.typography.bodySmall,
            color = TextSecondary,
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
        )
    }
}

@Composable
private fun SettingToggle(
    title: String,
    subtitle: String,
    checked: Boolean,
    onChange: (Boolean) -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onChange(!checked) }
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(text = title, style = MaterialTheme.typography.bodyLarge)
            Text(text = subtitle, style = MaterialTheme.typography.bodySmall, color = TextSecondary)
        }
        Switch(
            checked = checked,
            onCheckedChange = onChange,
            colors = SwitchDefaults.colors(checkedTrackColor = ElectricViolet),
        )
    }
}

@Composable
private fun SettingLink(title: String, value: String) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(text = title, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
        Text(text = value, style = MaterialTheme.typography.bodyMedium, color = TextSecondary)
    }
}
