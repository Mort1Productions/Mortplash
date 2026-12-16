# Mobile Classic audio stability

Reported: hosting Classic on mobile with four Mortbots, abrupt buzzing/cut-off sound. Source shows independent short cues and stale announcements, crossfades assuming writable media volume, and multiple reward harmonics. Physical reproduction remains outstanding.

Changes: bounded short-cue lane, suppress progress effects in final five seconds, per-question event identity, cancel stale announcements and fallback after failure, release reward and voice playback gently, reduce compact coin harmonics without moving arrivals, exclusive soundtrack transitions where volume cannot be controlled, lazy music loading and no restart on rapid taps. Desktop fades and all existing audio assets retained. Results music takes priority. No database, scoring, game or graphics changes.

Executed cue-gate checks for four rapid events, priority cancellation and expiry. Added build-integrated media stub regression. Full build and physical mobile reproduction remain outstanding.
