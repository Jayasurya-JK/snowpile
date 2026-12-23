import { useEffect } from 'react';
import { startSnow } from 'snowpile';

export default function Chat() {
  useEffect(() => {
    const snow = startSnow();
    return () => snow.stop();
  }, []);

  return (
    <>
      <div data-snow>Hello!</div>
      <input data-snow data-snowman placeholder="Type a message" />
    </>
  );
}
