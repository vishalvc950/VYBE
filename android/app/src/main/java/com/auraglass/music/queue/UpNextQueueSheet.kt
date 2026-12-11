package com.auraglass.music.queue

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.DragHandle
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SwipeToDismissBox
import androidx.compose.material3.SwipeToDismissBoxValue
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.material3.rememberSwipeToDismissBoxState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage

private val SurfaceDark = Color(0xFF0E0F18)
private val CardHighlight = Color(0x24A78BFA)
private val AccentViolet = Color(0xFFA78BFA)
private val TextPrimary = Color(0xFFF6F5FA)
private val TextMuted = Color(0xFF9899A8)
private val SwipeRemoveBg = Color(0xFF7F1D1D)

/**
 * Spotify-style Up Next Bottom Sheet displaying:
 * 1. "Now Playing"
 * 2. "Next in Queue" (manual priority tier with Clear Queue)
 * 3. "Next From: <Context>" (active album/playlist if present)
 * 4. "Next From: Autoplay" (recommended dynamic tier + "Autoplay similar content" Switch)
 *
 * Supports Swipe-to-Remove (SwipeToDismissBox) and Drag-to-Reorder on all upcoming tracks.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun UpNextQueueSheet(
    state: TwoTierQueueUiState,
    onDismiss: () -> Unit,
    onSelectItem: (QueueTier, Int) -> Unit,
    onMoveItem: (QueueTier, Int, QueueTier, Int) -> Unit,
    onRemoveItem: (QueueTier, Int) -> Unit,
    onClearManualQueue: () -> Unit,
    onToggleAutoplay: (Boolean) -> Unit,
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = SurfaceDark,
        contentColor = TextPrimary,
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxWidth(),
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            // --- 1. NOW PLAYING ---
            state.nowPlaying?.let { current ->
                item(key = "header-now-playing") {
                    Text(
                        text = "NOW PLAYING",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = AccentViolet,
                        modifier = Modifier.padding(horizontal = 4.dp, vertical = 4.dp),
                    )
                }

                item(key = "now-playing-${current.id}") {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(16.dp))
                            .background(CardHighlight)
                            .padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        AsyncImage(
                            model = current.artworkUrl,
                            contentDescription = current.title,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .size(48.dp)
                                .clip(RoundedCornerShape(10.dp)),
                        )
                        Spacer(Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = current.title,
                                color = TextPrimary,
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                text = current.artist,
                                color = AccentViolet,
                                style = MaterialTheme.typography.bodySmall,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        Icon(
                            imageVector = Icons.Rounded.GraphicEq,
                            contentDescription = "Now playing",
                            tint = AccentViolet,
                        )
                    }
                }
            }

            // --- 2. NEXT IN QUEUE (USER-ADDED MANUAL TIER) ---
            if (state.manualQueue.isNotEmpty()) {
                item(key = "header-manual") {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(top = 8.dp, start = 4.dp, end = 4.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = "NEXT IN QUEUE · ${state.manualQueue.size}",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = TextPrimary,
                        )
                        TextButton(onClick = onClearManualQueue) {
                            Text("Clear queue", color = AccentViolet)
                        }
                    }
                    HorizontalDivider(color = Color.White.copy(alpha = 0.08f))
                }

                itemsIndexed(
                    items = state.manualQueue,
                    key = { _, item -> "manual-${item.entryId}" },
                ) { index, queued ->
                    SwipeableDraggableQueueRow(
                        queued = queued,
                        index = index,
                        totalInTier = state.manualQueue.size,
                        onClick = { onSelectItem(QueueTier.MANUAL, index) },
                        onMoveUp = {
                            if (index > 0) onMoveItem(QueueTier.MANUAL, index, QueueTier.MANUAL, index - 1)
                        },
                        onMoveDown = {
                            if (index < state.manualQueue.lastIndex) {
                                onMoveItem(QueueTier.MANUAL, index, QueueTier.MANUAL, index + 1)
                            }
                        },
                        onRemove = { onRemoveItem(QueueTier.MANUAL, index) },
                    )
                }
            }

            // --- 3. NEXT FROM: [CONTEXT SOURCE] ---
            if (state.contextQueue.isNotEmpty()) {
                item(key = "header-context") {
                    val label = state.contextSourceLabel.ifBlank { "Current Playlist" }
                    Text(
                        text = "NEXT FROM: ${label.uppercase()}",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = TextMuted,
                        modifier = Modifier.padding(top = 12.dp, start = 4.dp, end = 4.dp),
                    )
                    HorizontalDivider(color = Color.White.copy(alpha = 0.08f))
                }

                itemsIndexed(
                    items = state.contextQueue,
                    key = { _, item -> "context-${item.entryId}" },
                ) { index, queued ->
                    SwipeableDraggableQueueRow(
                        queued = queued,
                        index = index,
                        totalInTier = state.contextQueue.size,
                        onClick = { onSelectItem(QueueTier.CONTEXT, index) },
                        onMoveUp = {
                            if (index > 0) onMoveItem(QueueTier.CONTEXT, index, QueueTier.CONTEXT, index - 1)
                        },
                        onMoveDown = {
                            if (index < state.contextQueue.lastIndex) {
                                onMoveItem(QueueTier.CONTEXT, index, QueueTier.CONTEXT, index + 1)
                            }
                        },
                        onRemove = { onRemoveItem(QueueTier.CONTEXT, index) },
                    )
                }
            }

            // --- 4. NEXT FROM: AUTOPLAY + TOGGLE ---
            item(key = "header-autoplay") {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 12.dp, start = 4.dp, end = 4.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "NEXT FROM: AUTOPLAY",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = TextPrimary,
                        )
                        Text(
                            text = "Autoplay similar content",
                            style = MaterialTheme.typography.bodySmall,
                            color = TextMuted,
                        )
                    }
                    Switch(
                        checked = state.autoplaySimilarContent,
                        onCheckedChange = onToggleAutoplay,
                        colors = SwitchDefaults.colors(
                            checkedThumbColor = TextPrimary,
                            checkedTrackColor = AccentViolet,
                        ),
                    )
                }
                HorizontalDivider(color = Color.White.copy(alpha = 0.08f))
            }

            if (!state.autoplaySimilarContent) {
                item(key = "autoplay-disabled") {
                    Text(
                        text = "Autoplay similar content is turned off. Playback will stop after your current queue finishes.",
                        style = MaterialTheme.typography.bodySmall,
                        color = TextMuted,
                        modifier = Modifier.padding(vertical = 16.dp, horizontal = 8.dp),
                    )
                }
            } else {
                itemsIndexed(
                    items = state.autoplayQueue,
                    key = { _, item -> "autoplay-${item.entryId}" },
                ) { index, queued ->
                    SwipeableDraggableQueueRow(
                        queued = queued,
                        index = index,
                        totalInTier = state.autoplayQueue.size,
                        onClick = { onSelectItem(QueueTier.AUTOPLAY, index) },
                        onMoveUp = {
                            if (index > 0) onMoveItem(QueueTier.AUTOPLAY, index, QueueTier.AUTOPLAY, index - 1)
                        },
                        onMoveDown = {
                            if (index < state.autoplayQueue.lastIndex) {
                                onMoveItem(QueueTier.AUTOPLAY, index, QueueTier.AUTOPLAY, index + 1)
                            }
                        },
                        onRemove = { onRemoveItem(QueueTier.AUTOPLAY, index) },
                    )
                }

                if (state.isReplenishingAutoplay) {
                    item(key = "autoplay-loading") {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 12.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(16.dp),
                                strokeWidth = 2.dp,
                                color = AccentViolet,
                            )
                            Spacer(Modifier.width(8.dp))
                            Text(
                                text = "Replenishing related tracks...",
                                style = MaterialTheme.typography.bodySmall,
                                color = AccentViolet,
                            )
                        }
                    }
                }
            }

            item(key = "bottom-spacer") {
                Spacer(Modifier.height(24.dp))
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SwipeableDraggableQueueRow(
    queued: QueuedTrack,
    index: Int,
    totalInTier: Int,
    onClick: () -> Unit,
    onMoveUp: () -> Unit,
    onMoveDown: () -> Unit,
    onRemove: () -> Unit,
) {
    val dismissState = rememberSwipeToDismissBoxState(
        confirmValueChange = { value ->
            if (value == SwipeToDismissBoxValue.EndToStart) {
                onRemove()
                true
            } else {
                false
            }
        },
    )

    var accumulatedDragY by remember { mutableFloatStateOf(0f) }

    SwipeToDismissBox(
        state = dismissState,
        enableDismissFromStartToEnd = false,
        backgroundContent = {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .clip(RoundedCornerShape(12.dp))
                    .background(SwipeRemoveBg)
                    .padding(horizontal = 16.dp),
                contentAlignment = Alignment.CenterEnd,
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        imageVector = Icons.Rounded.Delete,
                        contentDescription = "Remove from queue",
                        tint = Color(0xFFFECACA),
                    )
                    Spacer(Modifier.width(6.dp))
                    Text(
                        text = "Remove",
                        color = Color(0xFFFECACA),
                        style = MaterialTheme.typography.labelMedium,
                    )
                }
            }
        },
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(SurfaceDark)
                .clickable(onClick = onClick)
                .padding(horizontal = 8.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(
                imageVector = Icons.Rounded.DragHandle,
                contentDescription = "Drag to reorder",
                tint = TextMuted,
                modifier = Modifier
                    .size(28.dp)
                    .pointerInput(queued.entryId, index) {
                        detectDragGesturesAfterLongPress(
                            onDragStart = { accumulatedDragY = 0f },
                            onDragCancel = { accumulatedDragY = 0f },
                            onDragEnd = { accumulatedDragY = 0f },
                            onDrag = { change, dragAmount ->
                                change.consume()
                                accumulatedDragY += dragAmount.y
                                val stepPx = 56.dp.toPx()
                                if (accumulatedDragY <= -stepPx) {
                                    accumulatedDragY = 0f
                                    onMoveUp()
                                } else if (accumulatedDragY >= stepPx) {
                                    accumulatedDragY = 0f
                                    onMoveDown()
                                }
                            },
                        )
                    },
            )

            Spacer(Modifier.width(6.dp))

            AsyncImage(
                model = queued.track.artworkUrl,
                contentDescription = queued.track.title,
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .size(40.dp)
                    .clip(RoundedCornerShape(8.dp)),
            )

            Spacer(Modifier.width(10.dp))

            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = queued.track.title,
                    color = TextPrimary,
                    style = MaterialTheme.typography.bodyMedium,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = queued.track.artist,
                    color = TextMuted,
                    style = MaterialTheme.typography.bodySmall,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            IconButton(
                onClick = onMoveUp,
                enabled = index > 0,
                modifier = Modifier.size(32.dp),
            ) {
                Icon(
                    imageVector = Icons.Rounded.KeyboardArrowUp,
                    contentDescription = "Move up",
                    tint = if (index > 0) TextMuted else TextMuted.copy(alpha = 0.25f),
                )
            }

            IconButton(
                onClick = onMoveDown,
                enabled = index < totalInTier - 1,
                modifier = Modifier.size(32.dp),
            ) {
                Icon(
                    imageVector = Icons.Rounded.KeyboardArrowDown,
                    contentDescription = "Move down",
                    tint = if (index < totalInTier - 1) TextMuted else TextMuted.copy(alpha = 0.25f),
                )
            }
        }
    }
}
