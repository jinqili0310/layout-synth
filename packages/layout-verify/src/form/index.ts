/** Forms with conditions (SPEC 2.5, Forms): the verifier's own evaluator, states, projection and input rules. */
export { conditionHolds, ruleHolds, shownEntries, type Answers } from './evaluate';
export { candidatesOf, formStates, type FormStates } from './states';
export { pageStates, projectPage, verifyFormStates, type PageState, type PageStates, type StateReport } from './page';
