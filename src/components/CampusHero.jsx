import { useRef, useState } from 'react';
import { campusPhoto } from '../utils/campusPhotos';
import { ChevronRightIcon, PinIcon, PlusIcon, ArrowDownIcon, CloseIcon } from './icons';

const scenes = [
  ['02-admin-building.webp', 'Administration building'],
  ['07-residence-courtyard.webp', 'Residence courtyard'],
  ['06-student-centre-exterior.webp', 'Student Center'],
  ['01-amphitheatre.webp', 'Amphitheatre'],
];

export function HowItWorks({ onReport }) {
  const dialog = useRef(null);
  return (
    <>
      <button type="button" className="nav-help" onClick={() => dialog.current.showModal()}>How it works</button>
      <dialog className="guide" ref={dialog} aria-labelledby="guide-title">
        <div className="modal-header">
          <h2 id="guide-title" className="display">How it works</h2>
          <button className="icon-btn" aria-label="Close guide" onClick={() => dialog.current.close()}><CloseIcon /></button>
        </div>
        <ol>
          <li><strong>Describe the problem</strong><p>Choose a location and add a short description. You can include a photo. Keep contact details in the optional contact field.</p></li>
          <li><strong>Wait for review</strong><p>A resident assistant or administrator checks your report. Accepted reports become maintenance tickets.</p></li>
          <li><strong>Follow the repair</strong><p>Search the status board by room or ticket code. Sign in before reporting to also see review decisions under My reports.</p></li>
        </ol>
        <button className="submit-btn" onClick={() => { dialog.current.close(); onReport(); }}>Report an issue</button>
      </dialog>
    </>
  );
}

export default function CampusHero({ onReport }) {
  const [scene, setScene] = useState(0);
  const [file, place] = scenes[scene];
  const move = (step) => setScene((index) => (index + step + scenes.length) % scenes.length);
  return (
    <section className="public-hero" aria-labelledby="public-hero-title">
      <div key={file} className="public-hero-photo" aria-hidden="true" style={{ '--hero-image': 'url("' + campusPhoto(file) + '")' }} />
      <div className="site-width hero-layout">
        <div className="public-hero-copy">
          <h1 className="display" id="public-hero-title">Campus maintenance,<br /> <span>in the open.</span></h1>
          <p>Report a fault in your residence or anywhere on campus. Track repairs here, even without an account.</p>
          <div className="public-hero-actions">
            <button type="button" className="public-report-btn" onClick={onReport}><PlusIcon size={20} />Report an issue</button>
            <a className="public-board-link" href="#status-board">Track a report<ArrowDownIcon size={18} /></a>
          </div>
        </div>
        <div className="campus-views" role="group" aria-label="Campus photos">
          <span aria-live="polite"><PinIcon size={16} />{place}</span>
          <button aria-label="Previous campus photo" onClick={() => move(-1)}><ChevronRightIcon size={18} /></button>
          <button aria-label="Next campus photo" onClick={() => move(1)}><ChevronRightIcon size={18} /></button>
        </div>
      </div>
    </section>
  );
}
