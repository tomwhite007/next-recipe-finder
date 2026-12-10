# Recipe Finder - Requirements

## API Documentation

[TheMealDB API Documentation](https://www.themealdb.com/api.php)

## Base Components Provided

To help you focus on functionality rather than styling, **some** base UI components are already provided in the `components/` directory:

- **SearchBar.tsx** - Search input component
- **ActiveFilters.tsx** - Display of currently active filters
- **MealCard.tsx** - Card component for displaying meals
- **Pagination.tsx** - Pagination controls
- **EmptyState.tsx** - Empty state component
- **FilterPanel.tsx** - Filter controls for categories and areas **(TO BE IMPLEMENTED)**

These components come with test files and basic styling. You can use them as-is or customise them as needed for your implementation.

**While UI design is not the primary focus, functionality, code quality, and your approach are crucial.**

## Live Example

A reference implementation is available to demonstrate the expected functionality and user experience:

- **URL:** <https://recipe-finder-technical-assessment.netlify.app/>
- **Password:** `maps-test-2026!`

Review this example to understand:

- Search and filtering behaviour
- Progressive enhancement implementation
- Responsive design patterns
- Overall application flow and user interactions

Use this as a guide for your implementation, while applying your own technical approach and code organisation.

## Technical Requirements

| ID | Requirement |
|----|-------------|
| **1. Search Functionality** | |
| 1.1 | Implement a search form that allows users to search meals by name |
| 1.2 | The search must work without JavaScript using HTML forms and server-side handling |
| 1.3 | Support progressive enhancement: basic search works without JS, enhanced with client-side features if JS is available |
| 1.4 | Handle empty search states appropriately |
| 1.5 | Display search results from the server |
| **2. Filtering System** | |
| 2.1 | Implement filters for the following categories:<br>• Category (e.g., Beef, Chicken, Dessert, Vegetarian)<br>• Area/Cuisine (e.g., Italian, Mexican, Chinese, American) |
| 2.2 | Filters must work without JavaScript using HTML forms and server-side handling |
| 2.3 | Users must be able to select multiple values within each filter type (e.g., multiple areas like "Italian" and "Mexican", or multiple categories) |
| 2.4 | Within a single filter type (category OR area), use OR logic: selecting "Italian" and "Mexican" areas shows meals from either cuisine |
| 2.5 | Across different filter types, use AND logic: selecting "Chicken" category AND "Italian" area shows only Italian chicken dishes. Example: Category=[Beef, Chicken] AND Area=[Italian] returns meals that are (Beef OR Chicken) AND Italian |
| 2.6 | Support progressive enhancement with form submissions |
| **3. Meal List View** | |
| 3.1 | Display meals in a responsive grid layout (use provided MealCard component) |
| 3.2 | Each meal card must show:<br>• Meal thumbnail image<br>• Meal name<br>• Clickable link to navigate to detail page |
| 3.3 | Implement proper loading states |
| 3.4 | Handle empty results gracefully (use provided EmptyState component) |
| **4. Pagination** | |
| 4.1 | Implement pagination when there are more than 12 results (use provided Pagination component) |
| 4.2 | Display 12 meals per page |
| 4.3 | Show pagination controls (previous, next, page numbers) |
| 4.4 | Pagination must work without JavaScript using URL query parameters |
| 4.5 | Preserve search and filter state when navigating between pages |
| 4.6 | Show current page indicator and total page count |
| 4.7 | Handle edge cases (first page, last page, invalid page numbers) |
| **5. Recipe Detail Page** | |
| 5.1 | Create a dedicated page at route `/meals/[id]` |
| 5.2 | Display full-size meal image |
| 5.3 | Display meal name, category, and area |
| 5.4 | Display complete ingredient list with measurements |
| 5.5 | Display step-by-step cooking instructions |
| 5.6 | Display additional metadata (tags, YouTube video link if available) |
| 5.7 | Provide back navigation to main page |
| **6. API Caching** | |
| 6.1 | Implement caching for API requests to improve performance and reduce unnecessary API calls |
| 6.2 | Consider and implement cache invalidation strategies |
| 6.3 | You may use any caching approach: HTTP caching, in-memory caching, Next.js caching features, etc. |
| **7. Error Handling** | |
| 7.1 | Implement network error handling with user-friendly messages |
| 7.2 | Handle invalid meal ID on detail page |
| **8. Testing** | |
| 8.1 | Write tests for:<br>• Components<br>• API service functions<br>• Caching implementation |

### General Must Haves

- TypeScript with proper type definitions
- Server-side rendering using Next.js getServerSideProps
- Progressive enhancement - functionality works without JavaScript
- Clean code organisation and file structure

### Bonus Points

- Accessibility considerations (ARIA labels, keyboard navigation, semantic HTML)
- Client-side enhancements that gracefully degrade
- Code comments explaining complex logic
- Clean, intuitive UI/UX
