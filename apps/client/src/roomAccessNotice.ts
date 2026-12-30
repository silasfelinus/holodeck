/** Display state only: none of these values grant room or media authorization. */
export type RoomAccessCheck = 'out' | 'checking' | 'no-room' | 'choose' | 'verified' | 'unavailable'

export function publicMediaAccount(check: RoomAccessCheck, retry: boolean, visiting: boolean) {
  if (visiting) return { action: 'Account', line: 'Guest invitation. Open Account to access your own shared rooms.' }
  if (check === 'checking') return { action: 'Open Account', line: 'Checking your sign-in. These are the public shelves.' }
  if (check === 'no-room') return { action: 'Check room access', line: 'Signed in, but no room is shared with this account. Ask the room owner for access.' }
  if (check === 'choose') return { action: 'Choose a room', line: 'Signed in. Choose one of your rooms to open shared media.' }
  if (check === 'verified') return { action: retry ? 'Check room access' : 'Open Account', line: 'Signed in. Join an authorized room to open shared media.' }
  if (check === 'unavailable') return { action: 'Open Account', line: 'Could not verify room access. These are the public shelves.' }
  return { action: 'Family sign-in', line: '' }
}
