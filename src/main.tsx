import { render } from 'preact';
import { boot } from './app/boot.ts';
import { App } from './ui/App.tsx';
import './ui/styles/base.css';
import './ui/styles/play.css';

const app = document.getElementById('app');
const canvas = document.getElementById('stage');
if (app && canvas) {
  render(<App />, app);
  void boot(canvas);
}
