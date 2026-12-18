// components
import ChaiseSpinner from '@isrd-isi-edu/chaise/src/components/spinner';
import AudiogramChart from '@isrd-isi-edu/deriva-webapps/src/components/audiogram/audiogram-chart';
import AudiogramLegend from '@isrd-isi-edu/deriva-webapps/src/components/audiogram/audiogram-legend';
import AudiogramSaveBar from '@isrd-isi-edu/deriva-webapps/src/components/audiogram/audiogram-save-bar';
import AudiogramSummary from '@isrd-isi-edu/deriva-webapps/src/components/audiogram/audiogram-summary';
import AudiogramTable from '@isrd-isi-edu/deriva-webapps/src/components/audiogram/audiogram-table';

// hooks
import { useLayoutEffect, type JSX } from 'react';
import useError from '@isrd-isi-edu/chaise/src/hooks/error';
import { useLoadAudiogram } from '@isrd-isi-edu/deriva-webapps/src/hooks/audiogram';

// models
import { AudiogramConfig } from '@isrd-isi-edu/deriva-webapps/src/models/audiogram-config';

// providers
import { useAudiogramStore } from '@isrd-isi-edu/deriva-webapps/src/providers/audiogram';

// utils
import { attachContainerHeightSensors } from '@isrd-isi-edu/chaise/src/utils/ui-utils';

export type AudiogramAppProps = {
  config: AudiogramConfig;
};

const AudiogramApp = ({ config }: AudiogramAppProps): JSX.Element => {
  const { errors } = useError();
  const isLoading = useAudiogramStore((state) => state.isLoading);

  useLoadAudiogram(config);

  //-------------------  effects:   --------------------//

  // the height sensors keep the navbar sticky and let .audiogram-page scroll (chaise's <body> is overflow:hidden)
  useLayoutEffect(() => {
    if (isLoading || errors.length > 0) return;
    const sensors = attachContainerHeightSensors();
    return () => sensors?.forEach((sensor) => sensor && sensor.detach());
  }, [isLoading, errors.length]);

  //-------------------  render logic:   --------------------//

  // the error itself is shown by chaise's error modal
  if (errors.length > 0) {
    return <></>;
  }

  if (isLoading) {
    return <ChaiseSpinner />;
  }

  return (
    <div className='audiogram-content app-content-container'>
      {/* attachContainerHeightSensors needs this slot to exist, the CSS collapses it while empty */}
      <div className='top-panel-container' />
      <div className='bottom-panel-container'>
        <div className='audiogram-page'>
          <AudiogramSaveBar />
          <div className='audiogram-layout'>
            <div className='audiogram-ear audiogram-right-ear'>
              <AudiogramChart ear='right' />
            </div>
            <div className='audiogram-legend-col'>
              <AudiogramLegend />
              <AudiogramSummary />
            </div>
            <div className='audiogram-ear audiogram-left-ear'>
              <AudiogramChart ear='left' />
            </div>
          </div>
          <div className='audiogram-tables'>
            <div className='audiogram-tablecol'>
              <AudiogramTable ear='right' />
            </div>
            <div className='audiogram-tablecol'>
              <AudiogramTable ear='left' />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AudiogramApp;
