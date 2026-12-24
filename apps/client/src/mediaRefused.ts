/** The room service said no, rather than nothing or "not now". */
export const mediaRefused = (error: unknown) => [401, 403, 404].includes((error as { status?: number })?.status ?? 0)
