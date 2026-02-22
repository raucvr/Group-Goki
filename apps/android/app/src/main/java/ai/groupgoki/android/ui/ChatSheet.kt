package ai.groupgoki.android.ui

import androidx.compose.runtime.Composable
import ai.groupgoki.android.MainViewModel
import ai.groupgoki.android.ui.chat.ChatSheetContent

@Composable
fun ChatSheet(viewModel: MainViewModel) {
  ChatSheetContent(viewModel = viewModel)
}
