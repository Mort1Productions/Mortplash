import Game from './mortplash';
import TvScreen from './tv-screen';
import {AdminPanel} from './admin-panel';
export default function HostPage(){const query=new URLSearchParams(location.search);return query.has('room')?<TvScreen/>:query.get('view')==='admin'||query.get('controls')==='1'?<main className="admin-page"><AdminPanel standalone/></main>:<Game initialHost/>;}
