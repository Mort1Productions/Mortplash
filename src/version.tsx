import {version} from '../package.json';
export function Version(){return <small className="release-version" aria-label={'Mortplash version '+version}>v{version}</small>;}
