use std::sync::atomic::{AtomicU64, Ordering};

const HIDDEN: u64 = 0;
const PENDING: u64 = 1;
const SHOWN: u64 = 2;
const FLAGS: u64 = 3;

/// One atomic contains both the command generation and its visibility state,
/// so an old UI-thread callback cannot acknowledge a newer show or hide.
#[derive(Default)]
pub(super) struct SurfaceVisibility(AtomicU64);

impl SurfaceVisibility {
    pub(super) fn request_show(&self) -> Option<u64> {
        let mut state = self.0.load(Ordering::Acquire);
        loop {
            if state & FLAGS != HIDDEN {
                return None;
            }
            let ticket = Self::next_generation(state) | PENDING;
            match self
                .0
                .compare_exchange_weak(state, ticket, Ordering::AcqRel, Ordering::Acquire)
            {
                Ok(_) => return Some(ticket),
                Err(current) => state = current,
            }
        }
    }

    pub(super) fn request_hide(&self) -> u64 {
        let mut state = self.0.load(Ordering::Acquire);
        loop {
            let ticket = Self::next_generation(state);
            match self
                .0
                .compare_exchange_weak(state, ticket, Ordering::AcqRel, Ordering::Acquire)
            {
                Ok(_) => return ticket,
                Err(current) => state = current,
            }
        }
    }

    pub(super) fn is_current(&self, ticket: u64) -> bool {
        self.0.load(Ordering::Acquire) == ticket
    }

    pub(super) fn complete_show(&self, ticket: u64, succeeded: bool) {
        let state = (ticket & !FLAGS) | if succeeded { SHOWN } else { HIDDEN };
        let _ = self
            .0
            .compare_exchange(ticket, state, Ordering::AcqRel, Ordering::Acquire);
    }

    #[cfg(test)]
    pub(super) fn is_shown(&self) -> bool {
        self.0.load(Ordering::Acquire) & FLAGS == SHOWN
    }

    fn next_generation(state: u64) -> u64 {
        (state & !FLAGS).wrapping_add(FLAGS + 1)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pending_show_is_deduplicated_but_not_yet_shown() {
        let visibility = SurfaceVisibility::default();
        let ticket = visibility.request_show().unwrap();
        assert!(!visibility.is_shown());
        assert!(visibility.request_show().is_none());
        visibility.complete_show(ticket, true);
        assert!(visibility.is_shown());
        assert!(visibility.request_show().is_none());
    }

    #[test]
    fn failed_show_or_dispatch_allows_retry() {
        let visibility = SurfaceVisibility::default();
        let ticket = visibility.request_show().unwrap();
        visibility.complete_show(ticket, false);
        assert!(!visibility.is_shown());
        assert_ne!(visibility.request_show().unwrap(), ticket);
    }

    #[test]
    fn hide_invalidates_queued_show_and_late_completion() {
        let visibility = SurfaceVisibility::default();
        let ticket = visibility.request_show().unwrap();
        let hidden = visibility.request_hide();
        assert!(!visibility.is_current(ticket));
        visibility.complete_show(ticket, true);
        assert!(visibility.is_current(hidden));
        assert!(!visibility.is_shown());
    }

    #[test]
    fn old_hide_and_failed_show_cannot_override_new_show() {
        let visibility = SurfaceVisibility::default();
        let old = visibility.request_show().unwrap();
        let hide = visibility.request_hide();
        let current = visibility.request_show().unwrap();
        assert!(!visibility.is_current(hide));
        visibility.complete_show(old, false);
        assert!(visibility.is_current(current));
        visibility.complete_show(current, true);
        assert!(visibility.is_shown());
    }

    #[test]
    fn concurrent_renderers_schedule_only_one_show() {
        let visibility = std::sync::Arc::new(SurfaceVisibility::default());
        let barrier = std::sync::Arc::new(std::sync::Barrier::new(8));
        let threads: Vec<_> = (0..8)
            .map(|_| {
                let visibility = visibility.clone();
                let barrier = barrier.clone();
                std::thread::spawn(move || {
                    barrier.wait();
                    visibility.request_show()
                })
            })
            .collect();
        let tickets: Vec<_> = threads
            .into_iter()
            .filter_map(|thread| thread.join().unwrap())
            .collect();
        assert_eq!(tickets.len(), 1);
        assert!(visibility.is_current(tickets[0]));
    }
}
