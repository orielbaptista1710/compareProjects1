import Gallery from './HomePageComponents/Gallery'; 
import DiscoverFeaturedProjects from './HomePageComponents/DiscoverFeaturedProjects';
import RecentlyAdded from './HomePageComponents/RecentlyAdded';
import PostPropertyBanner from './HomePageComponents/PostPropertyBanner';
import HomeLoanBanner from './HomePageComponents/HomeLoanBanner';
import PriceTrends from './HomePageComponents/PriceTrends';
import HomeHero from './HomePageComponents/HomeHero';
import BrowseByType from './HomePageComponents/BrowseByType';
import HomeShortlist from './HomePageComponents/HomeShortlist';
import CompareBar from '../../shared/CompareBar/CompareBar';
import SectionErrorBoundary from '../../shared/SectionErrorBoundary/SectionErrorBoundary';

// import BaseLayout from '../../layouts/BaseLayout';
// import FullWidthSection from '../../layouts/FullWidthSection';

import { useCompare } from '../../contexts/CompareContext';
import Seo from '../../database/Seo';
import './Home.css';


function Home() {
  const {compareList , removeFromCompare } = useCompare();

  return (

    <div className="home-page">

      <Seo
        title="CompareProjects | Find & Compare Real Estate Projects"
        description="Search, compare, and discover the best real estate projects in India. Get detailed insights before you buy."
        // url="https://www.compareprojects.com/"
        // image="https://www.compareprojects.com/assets/home-og.jpg"
      />
 
      {/* The navigation bar is rendered once, by App.jsx. */}


     
      {/* <FullWidthSection> */}
      <section className="home-above-shortlist">

      <HomeHero />

      {compareList.length > 0 && (
        <CompareBar 
          compareList={compareList}
          removeFromCompare={removeFromCompare}
          
        />
      )}
      </section>


      {/* New Home sections go below the hero, each wrapped like this:
            <SectionErrorBoundary name="browse-by-type">
              <section><BrowseByType /></section>
            </SectionErrorBoundary>
          If the section crashes, only it disappears; the rest of Home stays up.
          See docs/proposals/HOME_PAGE_HANDOFF.md. */}

      <SectionErrorBoundary name="home-shortlist">
        <section><HomeShortlist /></section>
      </SectionErrorBoundary>

      <SectionErrorBoundary name="browse-by-type">
        <section><BrowseByType /></section>
      </SectionErrorBoundary>

      <SectionErrorBoundary name="featured-projects">
      <section>
      <DiscoverFeaturedProjects />
      </section>
      </SectionErrorBoundary>
      

      {/* </FullWidthSection> */}

    {/* <BaseLayout> */}


      {/* Team Section */}
      <SectionErrorBoundary name="recently-added">
      <section>
      <RecentlyAdded />
      </section>
      </SectionErrorBoundary>

      {/* </BaseLayout> */}

      

      {/* Post Property Section */}
      <section>
        <PostPropertyBanner />
      </section>
      {/* </FullWidthSection> */}

      {/* <FullWidthSection> */}

      {/* Gallery Section */}
      <section>
        <Gallery />
      </section>
    {/* </FullWidthSection> */}

    {/* <FullWidthSection> */}
      {/* Home loan promo */}
      <section>
        <HomeLoanBanner />
      </section>

      <SectionErrorBoundary name="price-trends">
        <PriceTrends />
      </SectionErrorBoundary>


    </div>
  );
}

export default Home;
