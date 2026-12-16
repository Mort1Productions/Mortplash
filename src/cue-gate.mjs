// One bounded short-cue lane per audio context.
export function createCueGate(){let active=null;return {claim(now,duration,priority,cancel){if(active&&now<active.until){if(priority<=active.priority)return false;active.cancel();}active={until:now+duration,priority,cancel};return true;},stop(){if(active){active.cancel();active=null;}}};}
