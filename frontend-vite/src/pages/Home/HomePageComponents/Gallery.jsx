// Home "Find your city", after the owner's reference: a centred headline,
// a line and two buttons, then the localities of the city chosen in the
// header as photo cards in a curved 3D row (cards further from the middle
// turn inward and sit lower). Each card opens the property list for that
// locality. With no city chosen, the cards are cities instead.
import { memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ArrowUpRight } from 'lucide-react';

import API from '../../../api/api';
import { useCity } from '../../../contexts/CityContext';
import { getOptimizedPropertyImage, fallbackImg } from '../../../utils/propertyHelpers';
import './Gallery.css';

const SAMPLE_SIZE = 60;
const MAX_CARDS = 7;

// shortcut: localities come from the city's newest SAMPLE_SIZE listings, grouped
// here, so a locality with only older listings can be missing. Move to a
// backend "localities with cover photo" endpoint if that matters.
const groupPlaces = (listings, field) => {
  const groups = new Map();
  for (const listing of listings) {
    const name = typeof listing?.[field] === 'string' ? listing[field].trim() : '';
    if (!name) continue;
    const key = name.toLowerCase();
    const group = groups.get(key) ?? { name, count: 0, listing };
    group.count += 1;
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count).slice(0, MAX_CARDS);
};

// Middle card first in importance: order the places so the busiest sits in
// the middle of the arc and the rest fan out to both sides.
const toArc = (places) => {
  const arc = [];
  places.forEach((p, i) => (i % 2 ? arc.unshift(p) : arc.push(p)));
  return arc;
};

const Gallery = () => {
  const navigate = useNavigate();
  const { city } = useCity();
  const field = city ? 'locality' : 'city';

  const { data: places = [] } = useQuery({
    queryKey: ['gallery-places', city ?? 'all'],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: SAMPLE_SIZE });
      if (city) params.append('city', city);
      const res = await API.get(`/api/properties?${params}`);
      return groupPlaces(Array.isArray(res.data?.data) ? res.data.data : [], field);
    },
    staleTime: 5 * 60 * 1000,
  });

  if (places.length === 0) return null;

  const placeHref = (name) => {
    const params = new URLSearchParams();
    if (city) {
      params.append('city', city);
      params.append('locality', name);
    } else {
      params.append('city', name);
    }
    return `/properties?${params}`;
  };

  const arc = toArc(places);
  const middle = Math.floor(arc.length / 2);

  return (
    <section className="gal-section" aria-labelledby="gal-heading">
      <div className="gal-intro">
        <span className="gal-accent" aria-hidden="true" />
        <h2 id="gal-heading" className="gal-heading">
          {city ? (
            <>
              Find your place in <span className="gal-heading-city">{city}</span>
            </>
          ) : (
            'Find your city'
          )}
        </h2>
        <p className="gal-subtitle">
          {city
            ? `Popular localities with new projects in ${city}.`
            : 'Popular cities with new projects.'}
        </p>
        <div className="gal-actions">
          <button
            type="button"
            className="gal-cta"
            onClick={() => navigate(city ? `/properties?city=${encodeURIComponent(city)}` : '/properties')}
          >
            {city ? `Explore ${city}` : 'Explore all'}
            <ArrowRight size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="gal-round"
            onClick={() => navigate('/properties')}
            aria-label="See all properties"
          >
            <ArrowUpRight size={20} aria-hidden="true" />
          </button>
        </div>
      </div>

      <ul className="gal-arc">
        {arc.map((place, i) => {
          const offset = Math.max(-3, Math.min(3, i - middle));
          const pos = offset < 0 ? `l${-offset}` : offset > 0 ? `r${offset}` : 'c';
          return (
            <li key={place.name} className={`gal-arc-item gal-arc-item--${pos}`}>
              <button
                type="button"
                className="gal-card"
                onClick={() => navigate(placeHref(place.name))}
                aria-label={`Explore properties in ${place.name}`}
              >
                <img
                  src={getOptimizedPropertyImage(place.listing, { width: 480, height: 640 })}
                  alt=""
                  className="gal-card__img"
                  loading="lazy"
                  decoding="async"
                  onError={(e) => {
                    e.currentTarget.src = fallbackImg;
                  }}
                />
                <span className="gal-card__title" aria-hidden="true">{place.name}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default memo(Gallery);
