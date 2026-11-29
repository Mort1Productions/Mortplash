import Game from './mortplash';
import TvScreen from './tv-screen';
export default function HostPage(){return new URLSearchParams(location.search).has('room')?<TvScreen/>:<Game initialHost/>;}
