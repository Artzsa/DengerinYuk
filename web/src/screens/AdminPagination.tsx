interface AdminPaginationProps {
  currentPage: number;
  totalPages: number;
  pageNumbers: number[];
  onPrevious: () => void;
  onNext: () => void;
  onPageChange: (page: number) => void;
}

export function AdminPagination({ currentPage, totalPages, pageNumbers, onPrevious, onNext, onPageChange }: AdminPaginationProps) {
  if (totalPages <= 1) return null;

  return (
    <nav className="admin-pagination" aria-label="Pagination kartu">
      <button
        type="button"
        className="button button-secondary admin-page-button"
        disabled={currentPage <= 1}
        onClick={onPrevious}
      >
        Sebelumnya
      </button>
      <div className="admin-page-numbers">
        {pageNumbers.map((pageNumber) => (
          <button
            key={pageNumber}
            type="button"
            className={`admin-page-number${pageNumber === currentPage ? ' is-active' : ''}`}
            aria-label={`Halaman ${pageNumber}`}
            aria-current={pageNumber === currentPage ? 'page' : undefined}
            onClick={() => onPageChange(pageNumber)}
          >
            {pageNumber}
          </button>
        ))}
      </div>
      <span className="admin-page-info">Halaman {currentPage} dari {totalPages}</span>
      <button
        type="button"
        className="button button-secondary admin-page-button"
        disabled={currentPage >= totalPages}
        onClick={onNext}
      >
        Berikutnya
      </button>
    </nav>
  );
}
