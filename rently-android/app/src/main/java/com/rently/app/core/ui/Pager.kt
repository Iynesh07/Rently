package com.rently.app.core.ui

import com.rently.app.core.network.ErrorMessages
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class PageResult<T>(val items: List<T>, val hasMore: Boolean, val total: Int = items.size, val fromCache: Boolean = false)

data class PagedState<T>(
    val items: List<T> = emptyList(),
    val initialLoading: Boolean = true,
    val refreshing: Boolean = false,
    val loadingMore: Boolean = false,
    val hasMore: Boolean = false,
    val total: Int = 0,
    val error: String? = null,
    val offline: Boolean = false,
    val fromCache: Boolean = false,
    val page: Int = 0,
)

/** Simple page-number pagination with refresh, load-more and error states. Not tied to Android for easy testing. */
class Pager<T>(private val scope: CoroutineScope, private val load: suspend (page: Int) -> PageResult<T>) {
    private val _state = MutableStateFlow(PagedState<T>())
    val state: StateFlow<PagedState<T>> = _state.asStateFlow()
    private var job: Job? = null

    fun refresh(showSpinner: Boolean = false) {
        job?.cancel()
        _state.update { it.copy(refreshing = showSpinner, initialLoading = it.items.isEmpty() && !showSpinner, error = null) }
        job = scope.launch { fetch(1, replace = true) }
    }

    fun loadMore() {
        val s = _state.value
        if (job?.isActive == true || !s.hasMore || s.error != null) return
        _state.update { it.copy(loadingMore = true) }
        job = scope.launch { fetch(s.page + 1, replace = false) }
    }

    fun retry() = if (_state.value.items.isEmpty()) refresh() else {
        _state.update { it.copy(error = null) }
        loadMore()
    }

    private suspend fun fetch(page: Int, replace: Boolean) {
        try {
            val result = load(page)
            _state.update {
                it.copy(
                    items = if (replace) result.items else it.items + result.items.filterNot { n -> n in it.items },
                    initialLoading = false,
                    refreshing = false,
                    loadingMore = false,
                    hasMore = result.hasMore && !result.fromCache,
                    total = result.total,
                    error = null,
                    offline = false,
                    fromCache = result.fromCache,
                    page = page,
                )
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Throwable) {
            _state.update {
                it.copy(
                    initialLoading = false,
                    refreshing = false,
                    loadingMore = false,
                    error = ErrorMessages.from(e),
                    offline = ErrorMessages.isOffline(e),
                )
            }
        }
    }
}
