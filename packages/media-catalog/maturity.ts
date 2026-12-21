// Existing provisioned mature shelves are always mature, including older configurations.
// Any other named library can be explicitly classified mature by the operator.
const legacyMature = /^(?:literotica|personal-[a-z0-9-]+|movies-(?:sensual|animation-mature|cinemax|b-movie))$/
export function matureLibrary(root: { id: string; mature?: boolean }) {
  return root.mature === true || legacyMature.test(root.id)
}
