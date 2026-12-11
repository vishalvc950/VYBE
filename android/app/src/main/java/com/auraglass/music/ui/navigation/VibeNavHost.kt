package com.auraglass.music.ui.navigation

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.LibraryMusic
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.LibraryMusic
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.auraglass.music.data.model.Track
import com.auraglass.music.ui.components.MiniPlayer
import com.auraglass.music.ui.screens.home.HomeScreen
import com.auraglass.music.ui.screens.library.LibraryScreen
import com.auraglass.music.ui.screens.library.LibraryViewModel
import com.auraglass.music.ui.screens.player.NowPlayingScreen
import com.auraglass.music.ui.screens.player.PlayerViewModel
import com.auraglass.music.ui.screens.playlist.PlaylistScreen
import com.auraglass.music.ui.screens.search.SearchScreen
import com.auraglass.music.ui.screens.settings.SettingsScreen
import com.auraglass.music.ui.theme.ElectricViolet
import com.auraglass.music.ui.theme.MiniPlayerBg
import com.auraglass.music.ui.theme.SurfaceAbyss
import com.auraglass.music.ui.theme.TextSecondary

object Routes {
    const val HOME = "home"
    const val SEARCH = "search"
    const val LIBRARY = "library"
    const val SETTINGS = "settings"
    const val NOW_PLAYING = "now_playing"
    const val PLAYLIST = "playlist/{id}"

    fun playlist(id: String) = "playlist/$id"
}

private data class BottomTab(
    val route: String,
    val label: String,
    val selectedIcon: ImageVector,
    val unselectedIcon: ImageVector,
)

private val tabs = listOf(
    BottomTab(Routes.HOME, "Home", Icons.Filled.Home, Icons.Outlined.Home),
    BottomTab(Routes.SEARCH, "Search", Icons.Filled.Search, Icons.Outlined.Search),
    BottomTab(Routes.LIBRARY, "Library", Icons.Filled.LibraryMusic, Icons.Outlined.LibraryMusic),
    BottomTab(Routes.SETTINGS, "Settings", Icons.Filled.Settings, Icons.Outlined.Settings),
)

@Composable
fun VibeNavHost(
    navController: NavHostController = rememberNavController(),
) {
    val playerViewModel: PlayerViewModel = viewModel()
    val libraryViewModel: LibraryViewModel = viewModel()
    val playerState by playerViewModel.ui.collectAsState()

    val backStack by navController.currentBackStackEntryAsState()
    val currentRoute = backStack?.destination?.route
    val showBottomBar = currentRoute in tabs.map { it.route }
    val showMiniPlayer = playerState.player.currentTrack != null && currentRoute != Routes.NOW_PLAYING

    val playTracks: (List<Track>, Int) -> Unit = { tracks, index ->
        playerViewModel.player.playAll(tracks, index)
    }
    val playTrackWithContext: (Track, List<Track>) -> Unit = { track, queue ->
        val idx = queue.indexOfFirst { it.id == track.id }.takeIf { it >= 0 } ?: 0
        playerViewModel.player.playAll(queue, idx)
    }

    Scaffold(
        containerColor = SurfaceAbyss,
        bottomBar = {
            Column {
                if (showMiniPlayer) {
                    MiniPlayer(
                        state = playerState.player,
                        onTap = { navController.navigate(Routes.NOW_PLAYING) },
                        onTogglePlay = { playerViewModel.togglePlayPause() },
                        onNext = { playerViewModel.next() },
                    )
                }
                if (showBottomBar) {
                    NavigationBar(containerColor = MiniPlayerBg) {
                        tabs.forEach { tab ->
                            val selected = currentRoute == tab.route
                            NavigationBarItem(
                                selected = selected,
                                onClick = {
                                    navController.navigate(tab.route) {
                                        popUpTo(Routes.HOME) { saveState = true }
                                        launchSingleTop = true
                                        restoreState = true
                                    }
                                },
                                icon = {
                                    Icon(
                                        imageVector = if (selected) tab.selectedIcon else tab.unselectedIcon,
                                        contentDescription = tab.label,
                                    )
                                },
                                label = { Text(tab.label) },
                                colors = NavigationBarItemDefaults.colors(
                                    selectedIconColor = ElectricViolet,
                                    selectedTextColor = ElectricViolet,
                                    unselectedIconColor = TextSecondary,
                                    unselectedTextColor = TextSecondary,
                                    indicatorColor = MiniPlayerBg,
                                ),
                            )
                        }
                    }
                }
            }
        },
    ) { padding ->
        NavHost(
            navController = navController,
            startDestination = Routes.HOME,
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            composable(Routes.HOME) {
                HomeScreen(onPlayTrack = playTrackWithContext)
            }
            composable(Routes.SEARCH) {
                SearchScreen(onPlayTrack = playTrackWithContext)
            }
            composable(Routes.LIBRARY) {
                LibraryScreen(
                    onPlayTracks = playTracks,
                    onOpenPlaylist = { id -> navController.navigate(Routes.playlist(id)) },
                    viewModel = libraryViewModel,
                )
            }
            composable(Routes.SETTINGS) {
                SettingsScreen()
            }
            composable(Routes.NOW_PLAYING) {
                NowPlayingScreen(
                    onBack = { navController.popBackStack() },
                    onPlayTrackInQueue = { index -> playerViewModel.jumpToQueue(index) },
                    viewModel = playerViewModel,
                )
            }
            composable(Routes.PLAYLIST) { entry ->
                val id = entry.arguments?.getString("id") ?: return@composable
                PlaylistScreen(
                    playlistId = id,
                    onBack = { navController.popBackStack() },
                    onPlayTracks = playTracks,
                    libraryViewModel = libraryViewModel,
                )
            }
        }
    }
}
