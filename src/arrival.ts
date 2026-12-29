/** What came after # when the page opened. Kept here because it is cleared from the address right away. */
export const hash = typeof window === 'undefined' ? '' : location.hash
